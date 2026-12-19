package online.krishansir.shared.catalog

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import kotlin.time.TimeMark
import kotlin.time.TimeSource

internal data class NewsMonth(val month: String, val count: Int)
internal data class NewsIndex(val asOf: String, val retentionStart: String, val months: List<NewsMonth>)
internal data class NewsArticle(val id: String, val date: String, val category: String, val source: String,
    val titles: Map<String,String>, val summaries: Map<String,String>, val sourceLinks: Map<String,String>,
    val automatic: Boolean)

internal fun validNewsDate(value: String): Boolean {
    if (!Regex("^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$").matches(value)) return false
    val y = value.substring(0,4).toInt()
    val m = value.substring(5,7).toInt()
    val d = value.substring(8,10).toInt()
    val leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0)
    val days = when(m) { 2 -> if(leap) 29 else 28; 4,6,9,11 -> 30; else -> 31 }
    return y in 2000..9999 && d <= days
}

/** Only public headlines are persisted; no private records, images or download permissions. */
interface PublicHeadlineStore {
    fun read(): String?
    fun write(value: String): Boolean
}

internal data class HeadlineSnapshot(val rows: List<HomeHeadline>, val saved: Boolean)

internal object OfflineHeadlineCodec {
    private const val MAX_LENGTH = 65536
    fun encode(rows: List<HomeHeadline>): String = buildJsonArray {
        rows.take(10).forEach { row ->
            add(buildJsonObject {
                put("id",row.id); put("title",row.title); put("date",row.date); put("source",row.source)
                row.titleHi?.let { put("hi",it) }
            })
        }
    }.toString()
    fun decode(raw: String?): List<HomeHeadline> {
        if (raw.isNullOrBlank() || raw.length > MAX_LENGTH) return emptyList()
        return runCatching {
            val array = Json.parseToJsonElement(raw).jsonArray
            require(array.size <= 10)
            array.map { element ->
                val row = element.jsonObject
                fun field(key: String): String = row[key]?.jsonPrimitive?.takeIf { it.isString }
                    ?.contentOrNull?.takeIf { it.length <= 1000 } ?: error("Invalid saved headline")
                val id=field("id"); val title=field("title"); val date=field("date")
                require(id.isNotBlank() && title.isNotBlank() && validNewsDate(date))
                val hi = if ("hi" in row) field("hi").takeIf { it.isNotBlank() } else null
                HomeHeadline(id,title,date,field("source"),titleHi=hi)
            }.distinctBy { it.id }
        }.getOrDefault(emptyList())
    }
}

private data class TimedNewsCache<T>(val mark: TimeMark, val value: T) {
    fun isFresh(maxAgeMillis: Long): Boolean = mark.elapsedNow().inWholeMilliseconds < maxAgeMillis
}

/** Public requests only, without student credentials. */
internal class CurrentAffairsClient(engine: HttpClientEngine? = null, private val offlineStore: PublicHeadlineStore? = null) {
    private val root = "https://krishansir.online/mobile-data/current-affairs/"
    private val monthPattern = Regex("^\\d{4}-(0[1-9]|1[0-2])$")
    // Keep repeat foreground polling off the network; explicit refresh clears these bounded entries.
    private val headlineCacheTtlMillis = 90000L
    private val archiveCacheTtlMillis = 240000L
    private var headlineCache: TimedNewsCache<List<HomeHeadline>>? = null
    private var indexCache: TimedNewsCache<NewsIndex>? = null
    private var monthCache: TimedNewsCache<Pair<String, List<NewsArticle>>>? = null
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private fun JsonObject.text(key: String, max: Int = 2000): String =
        (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
            ?.takeIf { it.isNotBlank() && it.length <= max } ?: error("Invalid news field")
    private fun JsonObject.number(key: String): Int = this[key]?.jsonPrimitive?.intOrNull ?: error("Invalid number")
    private fun previousYear(value: String): String {
        val year = value.substring(0,4).toInt()-1
        val suffix = value.substring(4)
        return year.toString().padStart(4,'0') + if(suffix == "-02-29") "-02-28" else suffix
    }
    private suspend fun fetch(file: String, max: Int): JsonObject {
        val response = client.get(root + file)
        check(response.status.isSuccess())
        val raw = response.bodyAsText()
        check(raw.length <= max)
        val value = Json.parseToJsonElement(raw).jsonObject
        check(value.number("schemaVersion") == 1)
        return value
    }
    suspend fun headlines(): List<HomeHeadline>? {
        headlineCache?.takeIf { it.isFresh(headlineCacheTtlMillis) }?.let { return it.value }
        val live = loadPublicHeadlines(client)
        if (live != null) headlineCache = TimedNewsCache(TimeSource.Monotonic.markNow(), live)
        return live
    }

    fun invalidateCache() {
        headlineCache = null
        indexCache = null
        monthCache = null
    }

    fun savedHeadlineSnapshot(): HeadlineSnapshot = HeadlineSnapshot(
        OfflineHeadlineCodec.decode(runCatching { offlineStore?.read() }.getOrNull()),true)

    suspend fun headlineSnapshot(): HeadlineSnapshot {
        val live = headlines()
        if (live != null) {
            // A successful empty feed replaces older data rather than resurrecting it.
            val encoded = OfflineHeadlineCodec.encode(live)
            if (encoded.length <= 65536) runCatching { offlineStore?.write(encoded) }
            return HeadlineSnapshot(live,false)
        }
        return savedHeadlineSnapshot()
    }

    suspend fun index(): NewsIndex? {
        indexCache?.takeIf { it.isFresh(archiveCacheTtlMillis) }?.let { return it.value }
        val loaded = try {
            val value = fetch("index.json", 65536)
            val asOf = value.text("asOf",10)
            val start = value.text("retentionStart",10)
            check(validNewsDate(asOf) && validNewsDate(start) && start == previousYear(asOf))
            val entries = value["months"]!!.jsonArray
            check(entries.size in 1..13)
            val months = entries.map { element ->
                val row = element.jsonObject
                val month = row.text("month",7)
                val count = row.number("count")
                check(monthPattern.matches(month) && month in start.take(7)..asOf.take(7))
                check(row.text("file",12) == month + ".json" && count in 1..20000)
                NewsMonth(month,count)
            }
            check(months.map { it.month }.distinct().size == months.size)
            NewsIndex(asOf,start,months.sortedByDescending { it.month })
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
        if (loaded != null) {
            if (indexCache?.value != loaded) monthCache = null
            indexCache = TimedNewsCache(TimeSource.Monotonic.markNow(), loaded)
        }
        return loaded
    }

    suspend fun month(index: NewsIndex, month: String): CatalogResult<NewsArticle> {
        val expected = try { index.months.single { it.month == month } }
            catch (_: Exception) { return CatalogResult.Unavailable }
        if (!monthPattern.matches(month)) return CatalogResult.Unavailable
        monthCache?.takeIf {
            it.isFresh(archiveCacheTtlMillis) && it.value.first == month && it.value.second.size == expected.count
        }?.let { return CatalogResult.Loaded(it.value.second) }
        val loaded = try {
            val data = fetch(month + ".json", 16000000)
            check(data.text("month",7) == month)
            val rows = data["items"]!!.jsonArray
            check(rows.size == expected.count)
            val articles = rows.map { element ->
                val row = element.jsonObject
                val date = row.text("date",10)
                check(validNewsDate(date) && date.startsWith(month + "-") && date in index.retentionStart..index.asOf)
                val langs = row["languages"]!!.jsonArray.map { it.jsonPrimitive.content }
                check(langs.isNotEmpty() && langs.size <= 2 && langs.distinct().size == langs.size && langs.all { it in setOf("en","hi") })
                fun localized(field: String, max: Int) = langs.associateWith { row[field]!!.jsonObject.text(it,max) }
                val links = localized("sourceLinks",2048)
                check(links.values.all { value ->
                    val url = Url(value)
                    url.protocol == URLProtocol.HTTPS && url.host.isNotBlank() && url.user == null && url.password == null
                })
                val automatic = row["automatic"]!!.jsonPrimitive
                check(!automatic.isString)
                NewsArticle(row.text("id",200), date, row.text("category",100), row.text("source",500),
                    localized("title",2000), localized("summary",12000), links, automatic.boolean)
            }
            check(articles.map { it.id }.distinct().size == articles.size)
            CatalogResult.Loaded(articles.sortedByDescending { it.date })
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { CatalogResult.Unavailable }
        if (loaded is CatalogResult.Loaded) {
            // Only one archive month is retained, bounding memory even for large monthly files.
            monthCache = TimedNewsCache(TimeSource.Monotonic.markNow(), month to loaded.items)
        }
        return loaded
    }
    fun close() = client.close()
}
