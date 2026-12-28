package online.krishansir.shared.catalog

import io.ktor.client.HttpClient
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import online.krishansir.shared.boundedPosterJpeg
import online.krishansir.shared.study.PageImagePolicy
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.MobileAuthConfig

internal data class StudyItem(val id: String, val classLevel: String, val subject: String, val title: String,
    val chapter: String, val slideCount: Int, val format: String, val downloadAllowed: Boolean, val updatedAt: String? = null)
internal data class TestItem(val id: String, val titleEn: String, val titleHi: String, val classLevel: String,
    val subject: String, val durationMinutes: Int, val totalMarks: Int, val audience: String, val targetExam: String?)
internal sealed interface CatalogResult<out T> {
    data class Loaded<T>(val items: List<T>) : CatalogResult<T>
    data object Unavailable : CatalogResult<Nothing>
}

internal data class PublishedYouTubeLesson(val id: String, val level: String, val subject: String, val chapter: String, val title: String, val youtubeId: String) {
    val watchUrl: String get() = "https://www.youtube.com/watch?v=" + youtubeId
}

internal data class PublishedExam(val id: String, val label: String)
internal data class ExamNotice(val title: String, val hindi: String?, val authority: String, val date: String?, val discoveredAt: String?, val url: String)
internal data class ExamNoticeFeed(val checkedAt: String?, val sourceStatus: String?, val items: List<ExamNotice>)
internal data class PublishedExamNote(val id: String, val subject: String, val chapter: String, val title: String, val notes: String)

internal data class HomeNotice(val id: String, val title: String, val titleHi: String, val details: String, val detailsHi: String,
    val category: String, val pinned: Boolean, val link: String?)

internal data class HomePoster(val id: String, val title: String, val image: String, val href: String?)
internal data class HomePosterFeed(val posters: List<HomePoster>, val autoPlay: Boolean, val seconds: Int)
internal data class HomeHeadline(val id: String, val title: String, val date: String, val source: String, val imageUrl: String? = null, val titleHi: String? = null) {
    fun localizedTitle(language: String) = if (language == "hi") titleHi ?: title else title
}

internal suspend fun loadPublicHeadlines(client: HttpClient): List<HomeHeadline>? = try {
    val response = client.get("https://krishansir.online/current-affairs-highlights.json")
    check(response.status.isSuccess())
    val bytes = response.bodyAsChannel().readRemaining(2000001L).readByteArray()
    check(bytes.size <= 2000000)
    val raw = bytes.decodeToString(throwOnInvalidSequence = true)
    fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.takeIf { it.isString }
        ?.contentOrNull?.trim()?.takeIf { it.isNotBlank() && it.length <= 1000 }
    val rows = Json.parseToJsonElement(raw).jsonObject["items"]!!.jsonArray
    rows.asSequence().mapNotNull { entry ->
        val row = entry as? JsonObject ?: return@mapNotNull null
        val title = row["title"] as? JsonObject ?: return@mapNotNull null
        HomeHeadline(row.text("id") ?: return@mapNotNull null, title.text("en") ?: title.text("hi") ?: return@mapNotNull null,
            row.text("date")?.takeIf(::validNewsDate) ?: return@mapNotNull null, row.text("source") ?: "",
            safeHeadlinePhoto((row["imageUrl"] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull), title.text("hi"))
    }.distinctBy { it.id }.take(10).toList()
} catch(e: CancellationException) { throw e }
  catch(_: Exception) { null }

private val headlinePhotoHosts = setOf("pib.gov.in", "www.pib.gov.in", "static.pib.gov.in",
    "newsonair.gov.in", "www.newsonair.gov.in", "rbi.org.in", "www.rbi.org.in",
    "website.rbi.org.in", "rbidocs.rbi.org.in")
private val youtubeThumbnailHost = "i.ytimg.com"
private val uuidPattern = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
private val examSlugPattern = Regex("^exam:[a-z0-9][a-z0-9-]{0,62}$")
private val examIdPattern = Regex("^[a-z0-9][a-z0-9-]{0,62}$")
private val noticeDatePattern = Regex("^\\d{4}-\\d{2}-\\d{2}$")
private val youtubeIdPattern = Regex("^[A-Za-z0-9_-]{11}$")
private val base64JpegPattern = Regex("^[A-Za-z0-9+/]+={0,2}$")
private val politicalScienceFilePattern = Regex("^unit-(10|[1-9])-[a-f0-9]{64}\\.json$")
private val validClassLevels = (6..12).map(Int::toString).toSet()
private val validStudyFormats = setOf("pptx", "pdf", "docx")
private val validPosterSections = setOf("classes", "online-tests", "study-materials", "all-exams", "current-affairs", "about", "support", "contact", "results")

/** Derive a verified HTTPS YouTube thumbnail URL from an already-validated 11-character ID. */
internal fun youtubeThumbnailUrl(youtubeId: String): String? =
    if (youtubeIdPattern.matches(youtubeId)) "https://$youtubeThumbnailHost/vi/$youtubeId/hqdefault.jpg" else null

private fun safeHeadlinePhoto(value: String?): String? = value?.takeIf { it.length <= 2048 }?.let {
    runCatching {
        val url = Url(it)
        url.toString().takeIf { url.protocol == URLProtocol.HTTPS && url.port == 443 &&
            url.host in headlinePhotoHosts && url.user == null && url.password == null }
    }.getOrNull()
}

internal class PublicCatalogClient(private val config: MobileAuthConfig, engine: HttpClientEngine? = null) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private val feedCacheTtlMillis = 45000L
    @kotlin.concurrent.Volatile private var posterCache: TimedCacheEntry<HomePosterFeed>? = null
    @kotlin.concurrent.Volatile private var noticeCache: TimedCacheEntry<List<HomeNotice>>? = null
    @kotlin.concurrent.Volatile private var headlineCache: TimedCacheEntry<List<HomeHeadline>>? = null
    private val headlinePhotos = BoundedMediaCache(maxBytes = 4 * 1024 * 1024, maxEntries = 12)
    private val youtubeThumbs = BoundedMediaCache(maxBytes = 3 * 1024 * 1024, maxEntries = 24)

    fun invalidateCache() {
        posterCache = null
        noticeCache = null
        headlineCache = null
    }

    suspend fun clearMediaCache() {
        headlinePhotos.clear()
        youtubeThumbs.clear()
    }

    private fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
        ?.takeIf { it.isNotBlank() && it.length <= 1000 }
    private fun JsonObject.num(key: String) = (this[key] as? JsonPrimitive)?.intOrNull
    private fun JsonObject.flag(key: String) = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }?.booleanOrNull
    private fun JsonObject.id() = text("id")?.takeIf { uuidPattern.matches(it) }
    private fun material(row: JsonObject): StudyItem? {
        if (row.flag("published") != true || row.text("status") != "ready") return null
        val id = row.id() ?: return null
        val level = row.text("class_level")?.takeIf { it in validClassLevels } ?: return null
        val count = row.num("slide_count")?.takeIf { it in 1..10000 } ?: return null
        val format = row.text("source_format")?.takeIf { it in validStudyFormats } ?: return null
        return StudyItem(id, level, row.text("subject") ?: return null, row.text("title") ?: return null,
            row.text("chapter") ?: return null, count, format, row.flag("allow_download") == true, row.text("updated_at"))
    }
    private fun test(row: JsonObject): TestItem? {
        if (row.flag("is_published") != true) return null
        val title = row["title"] as? JsonObject ?: return null
        val audience = row.text("audience_type")?.takeIf { it in setOf("school","competitive") } ?: return null
        val level = row.text("class_level").orEmpty()
        val target = row.text("target_exam")
        if (audience == "school" && level !in validClassLevels) return null
        if (audience == "competitive" && target == null) return null
        return TestItem(row.text("id")?.takeIf { it.length <= 200 } ?: return null, title.text("en") ?: return null, title.text("hi") ?: return null,
            level, row.text("subject") ?: return null, row.num("duration_minutes")?.takeIf { it in 1..1440 } ?: return null,
            (row["total_marks"] as? JsonPrimitive)?.doubleOrNull?.takeIf { it in 1.0..100000.0 && it == it.toInt().toDouble() }?.toInt() ?: return null, audience, target)
    }
    suspend fun study(offset: Int = 0, classLevel: String? = null, limit: Int = 50): CatalogResult<StudyItem> = fetch("ksol_presentations",
        "id,class_level,subject,chapter,title,status,slide_count,published,allow_download,source_format,updated_at",
        mapOf("published" to "eq.true", "status" to "eq.ready", "order" to "created_at.desc,id.asc") +
            (classLevel?.takeIf { it in validClassLevels }?.let { mapOf("class_level" to "eq.$it") } ?: emptyMap()), offset, limit, ::material)
    suspend fun publishedStudyItems(ids: List<String>): CatalogResult<StudyItem> {
        if(ids.isEmpty()) return CatalogResult.Loaded(emptyList())
        if(ids.size > 50 || ids.distinct().size != ids.size || ids.any { !uuidPattern.matches(it) }) return CatalogResult.Unavailable
        val result = fetch("ksol_presentations",
            "id,class_level,subject,chapter,title,status,slide_count,published,allow_download,source_format,updated_at",
            mapOf("id" to "in.("+ids.joinToString(",")+")","published" to "eq.true","status" to "eq.ready"),
            0,ids.size,::material)
        return if(result is CatalogResult.Loaded && result.items.all { it.id in ids } &&
            result.items.map { it.id }.distinct().size == result.items.size) result else CatalogResult.Unavailable
    }
    suspend fun tests(offset: Int = 0, limit: Int = 50): CatalogResult<TestItem> = fetch("tests",
        "id,title,class_level,audience_type,target_exam,subject,duration_minutes,total_marks,is_published",
        mapOf("is_published" to "eq.true", "order" to "updated_at.desc.nullslast,id.asc"), offset, limit, ::test)
    suspend fun publishedTest(id: String): CatalogResult<TestItem> {
        if (id.isBlank() || id.length > 200 || id.any { it.isISOControl() }) return CatalogResult.Unavailable
        return fetch("tests",
            "id,title,class_level,audience_type,target_exam,subject,duration_minutes,total_marks,is_published",
            mapOf("is_published" to "eq.true", "id" to "eq.$id"), 0, 1) { row ->
            test(row)?.takeIf { it.id == id }
        }
    }
    /** Public learning feed, no authorization headers or private records. */
    suspend fun politicalScienceResource(file: String): String? {
        if (file != "index.json" && !politicalScienceFilePattern.matches(file)) return null
        val max = if (file == "index.json") 32768 else 800000
        return try {
            val response = client.get("https://krishansir.online/mobile-data/competitive/political-science/" + file)
            if (!response.status.isSuccess()) return null
            val bytes = response.bodyAsChannel().readRemaining(max.toLong() + 1L).readByteArray()
            if (bytes.size > max) null else bytes.decodeToString()
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
    }

    suspend fun examNotices(examId: String): ExamNoticeFeed? {
        val key = if (examId.startsWith("ugc-net")) "ugc-net" else examId
        val hosts = when (key) {
            "ctet" -> setOf("ctet.nic.in", "cdnbbsr.s3waas.gov.in")
            "ugc-net" -> setOf("ugcnet.nta.nic.in", "cdnbbsr.s3waas.gov.in")
            "htet" -> setOf("bseh.org.in", "www.bseh.org.in")
            "ssc" -> setOf("ssc.gov.in")
            "railways" -> setOf("rrbcdg.gov.in", "www.rrbcdg.gov.in")
            "haryana-cet" -> setOf("hssc.gov.in", "www.hssc.gov.in")
            "state-pcs" -> setOf("hpsc.gov.in", "www.hpsc.gov.in")
            "teacher-recruitment" -> setOf("hpsc.gov.in", "www.hpsc.gov.in", "hssc.gov.in", "www.hssc.gov.in")
            "upsc-hpsc" -> setOf("hpsc.gov.in", "www.hpsc.gov.in", "upsc.gov.in", "www.upsc.gov.in")
            "banking" -> setOf("ibps.in", "www.ibps.in")
            else -> return ExamNoticeFeed(null, null, emptyList())
        }
        return try {
            // Public feed only. Do not send Supabase headers or credentials to website resources.
            val response = client.get("https://krishansir.online/data/exam-notices.json")
            if (!response.status.isSuccess()) return null
            val body = response.bodyAsText()
            if (body.length > 512000) return null
            val root = Json.parseToJsonElement(body) as? JsonObject ?: return null
            val rows = root["items"] as? JsonArray ?: return null
            val items = rows.mapNotNull { element ->
                val row = element as? JsonObject ?: return@mapNotNull null
                if (row.text("exam") != key) return@mapNotNull null
                val address = row.text("url") ?: return@mapNotNull null
                val url = runCatching { Url(address) }.getOrNull() ?: return@mapNotNull null
                if (url.protocol != URLProtocol.HTTPS || url.port != 443 || url.host !in hosts || url.user != null || url.password != null) return@mapNotNull null
                ExamNotice(row.text("title") ?: return@mapNotNull null, row.text("hi"), row.text("authority") ?: return@mapNotNull null,
                    row.text("date")?.takeIf { noticeDatePattern.matches(it) }, row.text("discoveredAt")?.takeIf { noticeDatePattern.matches(it) }, url.toString())
            }.distinctBy { it.url }.sortedByDescending { it.date ?: it.discoveredAt ?: "" }.take(50)
            ExamNoticeFeed(root.text("checkedAt"), (root["sources"] as? JsonObject)?.text(key), items)
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
    }

    suspend fun competitiveExams(offset: Int = 0): CatalogResult<PublishedExam> =
        fetch("teacher_exam_master", "scope_key,label,active", mapOf("active" to "eq.true", "order" to "label.asc,scope_key.asc"),
            offset, 50) { row ->
            if (row.flag("active") != true) return@fetch null
            val key = row.text("scope_key")?.takeIf { examSlugPattern.matches(it) } ?: return@fetch null
            PublishedExam(key.removePrefix("exam:"), row.text("label") ?: return@fetch null)
        }

    suspend fun competitiveNotes(examId: String, offset: Int = 0): CatalogResult<PublishedExamNote> {
        if (!examIdPattern.matches(examId)) return CatalogResult.Unavailable
        return fetch("teacher_competitive_notes", "review_id,subject,chapter,title,notes,published,exam_id",
            mapOf("exam_id" to "eq.$examId", "published" to "eq.true", "order" to "created_at.desc,review_id.desc"),
            offset, 10) { row ->
            if (row.flag("published") != true || row.text("exam_id") != examId) return@fetch null
            val notes = (row["notes"] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
                ?.takeIf { it.isNotBlank() && it.length <= 45000 } ?: return@fetch null
            PublishedExamNote(row.text("review_id") ?: return@fetch null, row.text("subject") ?: return@fetch null,
                row.text("chapter") ?: return@fetch null, row.text("title") ?: return@fetch null, notes)
        }
    }

    // Public metadata only. No OAuth, provider API, video download or private credentials.
    private fun youtubeLesson(row: JsonObject): PublishedYouTubeLesson? {
        if (row.flag("published") != true) return null
        val id = row.id() ?: return null
        val level = row.text("class_level")?.takeIf { it in validClassLevels } ?: return null
        val video = row.text("youtube_id")?.takeIf { youtubeIdPattern.matches(it) } ?: return null
        return PublishedYouTubeLesson(id, level,
            row.text("subject")?.takeIf { it.length <= 100 } ?: return null,
            row.text("chapter")?.takeIf { it.length <= 150 } ?: return null,
            row.text("title")?.takeIf { it.length <= 200 } ?: return null, video)
    }
    suspend fun youtubeLessons(level: String?, offset: Int = 0): CatalogResult<PublishedYouTubeLesson> {
        if (level != null && level !in validClassLevels) return CatalogResult.Unavailable
        return fetch("ksol_study_video_links", "id,class_level,subject,chapter,title,youtube_id,published",
            mapOf("published" to "eq.true", "order" to "created_at.desc,id.asc") +
                (level?.let { mapOf("class_level" to "eq.$it") } ?: emptyMap()), offset, 30, ::youtubeLesson)
    }
    suspend fun publishedYouTubeLesson(id: String): CatalogResult<PublishedYouTubeLesson> {
        if (!uuidPattern.matches(id)) return CatalogResult.Unavailable
        return fetch("ksol_study_video_links", "id,class_level,subject,chapter,title,youtube_id,published",
            mapOf("published" to "eq.true", "id" to "eq.$id"), 0, 1) { row ->
            youtubeLesson(row)?.takeIf { it.id == id }
        }
    }

    private suspend fun <T> fetch(table: String, columns: String, filters: Map<String,String>, offset: Int, limit: Int,
        parse: (JsonObject) -> T?): CatalogResult<T> {
        require(offset in 0..100000 && limit in 1..50)
        return try {
            val response = client.get(config.projectUrl + "/rest/v1/" + table) {
                header("apikey", config.publishableKey)
                parameter("select", columns)
                parameter("limit", limit)
                parameter("offset", offset)
                filters.forEach { (key,value) -> parameter(key,value) }
            }
            if (!response.status.isSuccess()) return CatalogResult.Unavailable
            val body = response.bodyAsText()
            if (body.length > 512000) return CatalogResult.Unavailable
            val rows = Json.parseToJsonElement(body) as? JsonArray ?: return CatalogResult.Unavailable
            if (rows.size > limit) return CatalogResult.Unavailable
            val parsed = rows.map { parse(it as? JsonObject ?: return CatalogResult.Unavailable)
                ?: return CatalogResult.Unavailable }
            CatalogResult.Loaded(parsed)
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { CatalogResult.Unavailable }
    }
    /** Public homepage notices only, using database time for the visibility window. */
    suspend fun homeNotices(): CatalogResult<HomeNotice> {
        noticeCache?.takeIf { it.isFresh(feedCacheTtlMillis) }?.let { return CatalogResult.Loaded(it.value) }
        val result = fetch("site_notices",
            "id,title,details,category,link,is_pinned,is_published,show_on_homepage",
            mapOf("is_published" to "eq.true", "show_on_homepage" to "eq.true",
                "and" to "(or(starts_at.is.null,starts_at.lte.now),or(expires_at.is.null,expires_at.gt.now))",
                "category" to "not.ilike.test update", "order" to "is_pinned.desc,display_order.asc,published_at.desc,id.asc"),
            0, 50) { row ->
            if (row.flag("is_published") != true || row.flag("show_on_homepage") != true) return@fetch null
            val category = row.text("category") ?: return@fetch null
            if (category.trim().equals("test update", ignoreCase = true)) return@fetch null
            fun localized(key: String, lang: String): String {
                val raw = row[key]
                return when (raw) {
                    is JsonPrimitive -> if (raw.isString) raw.content.take(4000) else ""
                    is JsonObject -> {
                        fun read(language: String) = (raw[language] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull.orEmpty()
                        read(lang).ifBlank { read(if (lang == "en") "hi" else "en") }.take(4000)
                    }
                    else -> ""
                }
            }
            val title = localized("title", "en").ifBlank { return@fetch null }
            val link = row.text("link")?.let { candidate ->
                runCatching {
                    val url = Url(if (candidate.startsWith("/") && !candidate.startsWith("//")) "https://krishansir.online" + candidate else candidate)
                    url.toString().takeIf { url.protocol == URLProtocol.HTTPS && url.port == 443 && url.host == "krishansir.online" &&
                        url.user == null && url.password == null }
                }.getOrNull()
            }
            HomeNotice(row.text("id") ?: return@fetch null, title, localized("title", "hi"),
                localized("details", "en"), localized("details", "hi"), category, row.flag("is_pinned") == true, link)
        }
        if (result is CatalogResult.Loaded) noticeCache = TimedCacheEntry.of(result.items)
        else noticeCache = null
        return result
    }

    /** Same published website configuration used by Hero.tsx. No draft access. */
    suspend fun homePosters(): HomePosterFeed? {
        posterCache?.takeIf { it.isFresh(feedCacheTtlMillis) }?.let { return it.value }
        val loaded = try {
            val response = client.get(config.projectUrl + "/rest/v1/site_config_versions") {
                header("apikey", config.publishableKey)
                parameter("select", "sliderConfig:config->hero->sliderConfig")
                parameter("status", "eq.published")
                parameter("limit", 2)
            }
            check(response.status.isSuccess())
            val raw = response.bodyAsText()
            check(raw.length <= 2200000)
            val rows = Json.parseToJsonElement(raw).jsonArray
            check(rows.size <= 1)
            val value = rows.singleOrNull()?.jsonObject?.get("sliderConfig")
            val settings = when(value) {
                is JsonObject -> value
                is JsonPrimitive -> if(value.isString) Json.parseToJsonElement(value.content).jsonObject else null
                else -> null
            }
            val slides = (settings?.get("slides") as? JsonArray).orEmpty().take(9).mapNotNull { entry ->
                val row = entry as? JsonObject ?: return@mapNotNull null
                if(row.flag("enabled") == false) return@mapNotNull null
                val id = row.text("id")?.take(80) ?: return@mapNotNull null
                val image = (row["image"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                if(image.length > 180000 || !image.startsWith("data:image/jpeg;base64,/9j/") ||
                    !base64JpegPattern.matches(image.substringAfter(','))) return@mapNotNull null
                val href = row.text("href")?.let { candidate ->
                    runCatching {
                        val url = Url(if(candidate.startsWith("/") && !candidate.startsWith("//")) "https://krishansir.online" + candidate else candidate)
                        if(url.protocol == URLProtocol.HTTPS && url.host == "krishansir.online" && url.port == 443 && url.user == null && url.password == null &&
                            url.encodedPath.split('/').getOrNull(1) in validPosterSections) url.toString() else null
                    }.getOrNull()
                }
                HomePoster(id, row.text("title")?.take(150) ?: "KSOL poster", image, href)
            }.distinctBy { it.id }
            HomePosterFeed(slides, settings?.flag("autoPlay") != false, (settings?.num("seconds") ?: 5).coerceIn(3,15))
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { null }
        if (loaded != null) posterCache = TimedCacheEntry.of(loaded)
        return loaded
    }

    /** Use the same public daily headlines as the website; never send project credentials here. */
    suspend fun homeHeadlines(): List<HomeHeadline>? {
        headlineCache?.takeIf { it.isFresh(feedCacheTtlMillis) }?.let { return it.value }
        val loaded = loadPublicHeadlines(client)
        if (loaded != null) headlineCache = TimedCacheEntry.of(loaded)
        return loaded
    }

    /** Public editorial images only. No redirects, credentials, disk storage or unbounded download. */
    suspend fun headlinePhoto(item: HomeHeadline): ByteArray? {
        return try {
            val url = safeHeadlinePhoto(item.imageUrl) ?: return null
            headlinePhotos.get(url)?.let { return it }
            val loaded = client.prepareGet(url).execute { response ->
                if (!response.status.isSuccess()) return@execute null
                if ((response.headers[HttpHeaders.ContentLength]?.toLongOrNull() ?: 0L) > 786432L) return@execute null
                val mime = response.contentType()?.withoutParameters()?.toString()
                if (mime != "image/jpeg" && mime != "image/png") return@execute null
                val bytes = response.bodyAsChannel().readRemaining(786433L).readByteArray()
                if (bytes.size > 786432) null
                else if (mime == "image/jpeg" && boundedPosterJpeg(bytes, 786432)) bytes
                else if (mime == "image/png" && PageImagePolicy.accepts(bytes)) bytes
                else null
            }
            if (loaded != null) headlinePhotos.put(url, loaded)
            loaded
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
    }

    /** Verified public YouTube thumbnail only; no credentials, redirects, or disk persistence. */
    suspend fun youtubeThumbnail(youtubeId: String): ByteArray? {
        return try {
            val url = youtubeThumbnailUrl(youtubeId) ?: return null
            youtubeThumbs.get(url)?.let { return it }
            val loaded = client.prepareGet(url).execute { response ->
                if (!response.status.isSuccess()) return@execute null
                if ((response.headers[HttpHeaders.ContentLength]?.toLongOrNull() ?: 0L) > 262144L) return@execute null
                val mime = response.contentType()?.withoutParameters()?.toString()
                if (mime != "image/jpeg") return@execute null
                val bytes = response.bodyAsChannel().readRemaining(262145L).readByteArray()
                if (bytes.size > 262144 || !boundedPosterJpeg(bytes, 262144)) null else bytes
            }
            if (loaded != null) youtubeThumbs.put(url, loaded)
            loaded
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
    }

    fun close() = client.close()
}
