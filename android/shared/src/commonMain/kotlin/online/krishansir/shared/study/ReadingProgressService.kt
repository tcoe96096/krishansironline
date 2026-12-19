package online.krishansir.shared.study

import androidx.compose.runtime.compositionLocalOf
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.*
import online.krishansir.shared.catalog.StudyItem

internal data class ReadingPosition(val page: Int, val percent: Int)
internal data class RecentReading(val id: String, val version: String?, val page: Int?, val percent: Int)
internal sealed interface ReadingLookup {
    data class Available(val position: ReadingPosition?) : ReadingLookup
    data object Unavailable : ReadingLookup
}
internal val LocalReadingProgress = compositionLocalOf<ReadingProgressService?> { null }

/** Same row key and page/version format as PresentationLibrary on the website.
 * Every operation uses the current verified student session, never a guest or service key.
 */
internal class ReadingProgressService(private val config: MobileAuthConfig, private val controller: StudentSessionController) {
    private val client = HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 12000; connectTimeoutMillis = 8000 }
    }
    private val endpoint = config.projectUrl + "/rest/v1/student_learning_progress"
    private val fields = "student_id,material_id,progress_percent,last_position,updated_at"
    private data class Stored(val position: ReadingPosition?, val updated: String)
    private fun HttpRequestBuilder.auth(session: VerifiedStudentSession) {
        check(!session.isExpired())
        header("apikey",config.publishableKey)
        bearerAuth(session.accessToken)
    }
    private fun key(item: StudyItem) = "presentation:"+item.id
    suspend fun owner(): String? = controller.verifiedSession()?.takeUnless { it.isExpired() }?.userId
    private suspend fun read(session: VerifiedStudentSession,item: StudyItem): Pair<Boolean,Stored?> {
        val response = client.get(endpoint) {
            auth(session); parameter("select",fields)
            parameter("student_id","eq."+session.userId); parameter("material_id","eq."+key(item)); parameter("limit",2)
        }
        if(!response.status.isSuccess()) return false to null
        val raw = response.bodyAsChannel().readRemaining(32769L).readByteArray()
        if(raw.size > 32768) return false to null
        val rows = Json.parseToJsonElement(raw.decodeToString()).jsonArray
        if(rows.isEmpty()) return true to null
        val row = rows.singleOrNull()?.jsonObject ?: return false to null
        if(row["student_id"] != JsonPrimitive(session.userId) || row["material_id"] != JsonPrimitive(key(item))) return false to null
        val updated = row["updated_at"]?.jsonPrimitive?.contentOrNull?.takeIf { it.length in 1..80 } ?: return false to null
        val position = row["last_position"] as? JsonObject ?: return false to null
        val percent = row["progress_percent"]?.jsonPrimitive?.intOrNull?.takeIf { it in 0..100 } ?: return false to null
        val page = position["page"]?.jsonPrimitive?.intOrNull
        val matching = if(position["version"] == JsonPrimitive(item.updatedAt) && page != null && page in 1..item.slideCount)
            ReadingPosition(page,percent) else null
        return true to Stored(matching,updated)
    }
    suspend fun load(item: StudyItem, owner: String): ReadingLookup = try {
        val session = controller.verifiedSession()
        if(session == null || session.userId != owner || item.updatedAt.isNullOrBlank()) ReadingLookup.Unavailable
        else {
            val (ok,row) = read(session,item)
            if(ok && !session.isExpired() && this.owner() == owner) ReadingLookup.Available(row?.position) else ReadingLookup.Unavailable
        }
    } catch(e: CancellationException) { throw e } catch(_: Exception) { ReadingLookup.Unavailable }

    /** Fresh read + optimistic compare-and-swap. Never lower same-version progress.
     * A concurrent write is retried once against the newly saved row.
     */
    suspend fun save(item: StudyItem, owner: String, page: Int): Boolean {
        if(item.updatedAt.isNullOrBlank() || page !in 1..item.slideCount) return false
        return try {
            repeat(2) {
                val session = controller.verifiedSession()?.takeIf { it.userId == owner && !it.isExpired() } ?: return false
                val (ok,row) = read(session,item)
                if(!ok || this.owner() != owner) return false
                val percent = maxOf(row?.position?.percent ?: 0, kotlin.math.round(100.0*page/item.slideCount).toInt())
                val payload = buildJsonObject {
                    put("class_level",item.classLevel); put("subject",item.subject); put("chapter_title",item.title)
                    put("progress_percent",percent); put("last_position",buildJsonObject { put("page",page); put("version",item.updatedAt) })
                    if(row == null) { put("student_id",owner); put("material_id",key(item)) }
                }
                val response = if(row == null) client.post(endpoint) {
                    auth(session); parameter("on_conflict","student_id,material_id"); parameter("select",fields)
                    header("Prefer","resolution=ignore-duplicates,return=representation")
                    contentType(ContentType.Application.Json); setBody(payload.toString())
                } else client.patch(endpoint) {
                    auth(session); parameter("student_id","eq."+owner); parameter("material_id","eq."+key(item))
                    parameter("updated_at","eq."+row.updated); parameter("select",fields)
                    header("Prefer","return=representation"); contentType(ContentType.Application.Json); setBody(payload.toString())
                }
                if(!response.status.isSuccess()) return false
                val raw = response.bodyAsChannel().readRemaining(32769L).readByteArray()
                if(raw.size > 32768) return false
                val result = Json.parseToJsonElement(raw.decodeToString()).jsonArray
                if(result.isNotEmpty()) {
                    val saved = result.single().jsonObject
                    return saved["student_id"] == JsonPrimitive(owner) && saved["material_id"] == JsonPrimitive(key(item)) &&
                        saved["progress_percent"]?.jsonPrimitive?.intOrNull == percent &&
                        saved["last_position"]?.jsonObject?.get("page") == JsonPrimitive(page) &&
                        saved["last_position"]?.jsonObject?.get("version") == JsonPrimitive(item.updatedAt) && this.owner() == owner
                }
            }
            false
        } catch(e: CancellationException) { throw e } catch(_: Exception) { false }
    }
    /** Bounded recent history; public catalogue is checked separately before opening. */
    suspend fun recent(owner: String): List<RecentReading>? {
        return try {
            val session = controller.verifiedSession()?.takeIf { it.userId == owner && !it.isExpired() } ?: return null
            val response = client.get(endpoint) {
                auth(session); parameter("select","student_id,material_id,progress_percent,last_position")
                parameter("student_id","eq."+owner)
                parameter("material_id","like.presentation:*")
                parameter("order","last_opened_at.desc,id.asc"); parameter("limit",50)
            }
            if(!response.status.isSuccess()) return null
            val raw = response.bodyAsChannel().readRemaining(256001L).readByteArray()
            if(raw.size > 256000) return null
            val rows = Json.parseToJsonElement(raw.decodeToString()).jsonArray
            if(rows.size > 50) return null
            val entries = rows.map { element ->
                val row = element.jsonObject
                check(row["student_id"] == JsonPrimitive(owner))
                val material = row.getValue("material_id").jsonPrimitive.content
                check(material.startsWith("presentation:"))
                val id = material.removePrefix("presentation:")
                check(TeacherAccessContract.uuid.matches(id))
                val percent = row["progress_percent"]?.jsonPrimitive?.intOrNull?.takeIf { it in 0..100 } ?: error("Invalid progress")
                val position = row["last_position"] as? JsonObject
                RecentReading(id,position?.get("version")?.jsonPrimitive?.contentOrNull?.take(100),
                    position?.get("page")?.jsonPrimitive?.intOrNull?.takeIf { it in 1..10000 },percent)
            }
            check(entries.map { it.id }.distinct().size == entries.size)
            if(session.isExpired() || this.owner() != owner) null else entries
        } catch(e: CancellationException) { throw e } catch(_: Exception) { null }
    }

    fun close() = client.close()
}
