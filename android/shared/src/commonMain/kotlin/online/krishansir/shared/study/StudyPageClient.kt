package online.krishansir.shared.study

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.catalog.StudyItem

internal object PageImagePolicy {
    private val signature = byteArrayOf(-119,80,78,71,13,10,26,10)
    fun accepts(bytes: ByteArray): Boolean {
        if (bytes.size !in 33..8000000 || !bytes.copyOfRange(0,8).contentEquals(signature)) return false
        if (!bytes.copyOfRange(12,16).contentEquals("IHDR".encodeToByteArray())) return false
        fun intAt(offset: Int): Long = (offset until offset+4).fold(0L) { result, index ->
            (result shl 8) or (bytes[index].toLong() and 255)
        }
        val width = intAt(16)
        val height = intAt(20)
        return intAt(8) == 13L && width in 1..4096 && height in 1..4096 && width*height <= 12000000
    }
}

/** Bounded in-memory LRU for rendered pages only. Never persists originals or account data.
 * A fresh publication/version check is still required before every cache read.
 */
internal data class StudyCacheUsage(val pages: Int = 0, val bytes: Int = 0)

internal class StudyPageMemoryCache(private val maxBytes: Int = 16 * 1024 * 1024,
    private val maxEntries: Int = 6) {
    init { require(maxBytes > 0 && maxEntries > 0) }
    private val entries = linkedMapOf<String, ByteArray>()
    private var total = 0
    fun get(key: String): ByteArray? {
        val bytes = entries.remove(key) ?: return null
        entries[key] = bytes
        return bytes.copyOf()
    }
    fun put(key: String, bytes: ByteArray) {
        if (bytes.isEmpty() || bytes.size > maxBytes) return
        entries.remove(key)?.let { total -= it.size }
        while (entries.isNotEmpty() && (total > maxBytes - bytes.size || entries.size >= maxEntries)) {
            val oldest = entries.keys.first()
            total -= entries.remove(oldest)!!.size
        }
        entries[key] = bytes.copyOf()
        total += bytes.size
    }
    fun invalidateItem(id: String) {
        entries.keys.filter { it.startsWith("$id|") }.forEach { key ->
            total -= entries.remove(key)!!.size
        }
    }
    fun usage() = StudyCacheUsage(entries.size, total)
    fun clear() { entries.clear(); total = 0 }
}

/** Reads rendered pages and explicitly enabled original documents. */
internal class StudyPageClient(private val config: MobileAuthConfig, engine: HttpClientEngine? = null) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 20000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 20000; connectTimeoutMillis = 10000 }
    }
    private val pageCache = StudyPageMemoryCache()
    private val cacheLock = Mutex()
    private var cacheGeneration = 0L
    private val mutableCacheUsage = MutableStateFlow(StudyCacheUsage())
    val cacheUsage = mutableCacheUsage.asStateFlow()
    suspend fun clearMemoryCache() = cacheLock.withLock {
        cacheGeneration++
        pageCache.clear()
        mutableCacheUsage.value = pageCache.usage()
    }
    private suspend fun boundedBytes(response: io.ktor.client.statement.HttpResponse, limit: Long): ByteArray? {
        val lengths = response.headers.getAll(HttpHeaders.ContentLength)?.takeIf { it.isNotEmpty() }
        val declared = if (lengths == null) null else lengths.singleOrNull()?.toLongOrNull()
        if (lengths != null && (declared == null || declared !in 0..limit)) return null
        val bytes = response.bodyAsChannel().readRemaining(limit + 1L).readByteArray()
        if (bytes.size.toLong() > limit || (declared != null && declared != bytes.size.toLong())) {
            bytes.fill(0)
            return null
        }
        return bytes
    }
    private val uuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    private suspend fun current(item: StudyItem): JsonObject? {
        if (!uuid.matches(item.id)) return null
        val response = client.get(config.projectUrl + "/rest/v1/ksol_presentations") {
            header("apikey", config.publishableKey)
            parameter("select","id,published,status,slide_count,allow_download,updated_at,source_format")
            parameter("id","eq."+item.id)
            parameter("published","eq.true")
            parameter("status","eq.ready")
            parameter("limit",2)
        }
        if (!response.status.isSuccess()) return null
        // Publication metadata is expected to be a compact single row. Bound bytes before
        // decoding/parsing so an untrusted response cannot allocate an unbounded String.
        val body = boundedBytes(response, 65536L) ?: return null
        val row = try { Json.parseToJsonElement(body.decodeToString(throwOnInvalidSequence = true)).jsonArray.singleOrNull()?.jsonObject ?: return null }
            finally { body.fill(0) }
        return row.takeIf { it["id"]?.jsonPrimitive?.contentOrNull == item.id &&
            it["published"] == JsonPrimitive(true) && it["status"] == JsonPrimitive("ready") &&
            it["slide_count"]?.jsonPrimitive?.intOrNull == item.slideCount &&
            (item.updatedAt == null || it["updated_at"]?.jsonPrimitive?.contentOrNull == item.updatedAt) }
    }

    suspend fun page(item: StudyItem, index: Int): ByteArray? { return try {
        if (index !in 1..item.slideCount) null else {
            val generation = cacheLock.withLock { cacheGeneration }
            val metadata = current(item)
            if (metadata == null) {
                cacheLock.withLock {
                    cacheGeneration++
                    pageCache.invalidateItem(item.id)
                    mutableCacheUsage.value = pageCache.usage()
                }
                return null
            }
            val version = item.updatedAt
            val cacheKey = version?.let { item.id + "|" + it + "|" + index }
            if (cacheKey != null) {
                cacheLock.withLock { pageCache.get(cacheKey) }?.let { return it }
            }
            val bytes = client.prepareGet(config.projectUrl + "/storage/v1/object/ksol-ppt-slides/" + item.id + "/slide-" + index + ".png") {
                header("apikey", config.publishableKey)
            }.execute { response ->
                if (!response.status.isSuccess()) null
                else boundedBytes(response, 8000000L)?.let { bytes ->
                    if (PageImagePolicy.accepts(bytes)) bytes else { bytes.fill(0); null }
                }
            }
            if (bytes == null) return null
            var accepted = false
            try {
                // Publication may change while the image is in flight. Never return or cache
                // the downloaded page until a fresh metadata check confirms it is still public.
                val after = current(item)
                accepted = cacheLock.withLock {
                    if (after == null) {
                        cacheGeneration++
                        pageCache.invalidateItem(item.id)
                        mutableCacheUsage.value = pageCache.usage()
                        false
                    } else if (generation != cacheGeneration) {
                        false
                    } else {
                        if (cacheKey != null) {
                            pageCache.put(cacheKey, bytes)
                            mutableCacheUsage.value = pageCache.usage()
                        }
                        true
                    }
                }
                if (accepted) bytes else null
            } finally {
                if (!accepted) bytes.fill(0)
            }
        }
    } catch (e: CancellationException) { throw e }
      catch (_: Exception) { null }
    }

    /** Metadata check only; storage RLS must independently enforce any future download. */
    suspend fun downloadAllowed(item: StudyItem): Boolean = try {
        current(item)?.get("allow_download") == JsonPrimitive(true)
    } catch (e: CancellationException) { throw e }
      catch (_: Exception) { false }

    suspend fun original(item: StudyItem): ByteArray? = try {
        if(item.updatedAt==null || item.format !in setOf("pdf","pptx","docx") ||
            !uuid.matches(item.id)) null else {
            val before=current(item)
            if(before?.get("allow_download")!=JsonPrimitive(true) ||
                before["source_format"]!=JsonPrimitive(item.format)) null else {
                val bytes=client.prepareGet(config.projectUrl+"/storage/v1/object/ksol-ppt-originals/"+item.id+"/source."+item.format) {
                    header("apikey",config.publishableKey)
                }.execute { response ->
                    if(!response.status.isSuccess()) null
                    else boundedBytes(response, 20971520L)
                }
                if(bytes==null) null else {
                    var accepted=false
                    try {
                        val after=current(item)
                        accepted=StudyOriginalPolicy.accepts(bytes,item.format) && after?.get("allow_download")==JsonPrimitive(true) &&
                            after["source_format"]==JsonPrimitive(item.format)
                        if(accepted) bytes else null
                    } finally { if(!accepted) bytes.fill(0) }
                }
            }
        }
    } catch(e:CancellationException){throw e} catch(_:Exception){null}
    fun close() = client.close()
}

internal object StudyOriginalPolicy {
    fun accepts(bytes:ByteArray,format:String):Boolean {
        if(bytes.size !in 8..20971520)return false
        return when(format) {
            "pdf" -> bytes.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray())
            "pptx","docx" -> bytes.copyOfRange(0,4).contentEquals(byteArrayOf(80,75,3,4))
            else -> false
        }
    }
}
