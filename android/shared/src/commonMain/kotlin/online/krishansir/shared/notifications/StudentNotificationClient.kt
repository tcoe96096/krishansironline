package online.krishansir.shared.notifications

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.HttpResponse
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.*

internal data class StudentNotice(val id: String,val title: Map<String,String>,val body: Map<String,String>,
    val source: String,val priority: String,val publishedAt: String,val read: Boolean,val sourceId: String? = null)
internal sealed interface NoticeResponse {
    data class Loaded(val items: List<StudentNotice>) : NoticeResponse
    data object Unavailable : NoticeResponse
}

/** Student inbox and own read receipts. Server RLS is authoritative for class, schedule and expiry. */
internal class StudentNotificationClient(private val config: MobileAuthConfig,engine: HttpClientEngine?,
    private val session: VerifiedStudentSession) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private suspend fun boundedText(response: HttpResponse, limit: Long): String {
        val lengths = response.headers.getAll(HttpHeaders.ContentLength)?.takeIf { it.isNotEmpty() }
        val declared = lengths?.singleOrNull()?.toLongOrNull()
        check(lengths == null || (declared != null && declared in 0..limit))
        val bytes = response.bodyAsChannel().readRemaining(limit + 1L).readByteArray()
        return try {
            check(bytes.size.toLong() <= limit && (declared == null || declared == bytes.size.toLong()))
            bytes.decodeToString(throwOnInvalidSequence = true)
        } finally {
            bytes.fill(0)
        }
    }
    private fun HttpRequestBuilder.auth() {
        check(!session.isExpired())
        header("apikey",config.publishableKey)
        bearerAuth(session.accessToken)
    }
    private fun JsonObject.text(key: String,max: Int) = this[key]?.jsonPrimitive?.takeIf { it.isString }?.contentOrNull
        ?.takeIf { it.length in 1..max } ?: error("Invalid notification")
    private fun localized(value: JsonElement?,max: Int): Map<String,String> =
        (value as? JsonObject ?: error("Invalid text")).entries.filter { it.key in setOf("en","hi") }
            .associate { (key,entry) ->
                key to (entry.jsonPrimitive.takeIf { it.isString }?.contentOrNull?.takeIf { it.length <= max }
                    ?: error("Invalid localized text"))
            }
    suspend fun load(offset: Int = 0): NoticeResponse = try {
        check(offset in 0..100000)
        val response = client.get(config.projectUrl+"/rest/v1/student_notifications") {
            auth()
            parameter("select","id,title,body,source_type,source_id,published_at,priority")
            parameter("offset",offset)
            parameter("order","published_at.desc,id.asc")
            parameter("limit",50)
        }
        check(response.status.isSuccess())
        val raw = boundedText(response, 1500000L)
        val rows = Json.parseToJsonElement(raw).jsonArray
        check(rows.size <= 50)
        val notices = rows.map { element ->
            val row = element.jsonObject
            val id = row.text("id",36)
            check(TeacherAccessContract.uuid.matches(id))
            val source = row.text("source_type",30)
            val priority = row.text("priority",15)
            check(source in setOf("manual","notice","test","material","question"))
            check(priority in setOf("normal","important","urgent"))
            StudentNotice(id,localized(row["title"],2000),localized(row["body"],12000),source,priority,
                row.text("published_at",80),false,
                (row["source_id"] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.takeIf { TeacherAccessContract.uuid.matches(it) })
        }
        check(notices.map { it.id }.distinct().size == notices.size)
        val readIds = if(notices.isEmpty()) emptySet() else {
            val receipts = client.get(config.projectUrl+"/rest/v1/student_notification_reads") {
                auth()
                parameter("select","notification_id,student_id")
                parameter("student_id","eq."+session.userId)
                parameter("notification_id","in.("+notices.joinToString(",") { it.id }+")")
                parameter("limit",50)
            }
            check(receipts.status.isSuccess())
            val reads = Json.parseToJsonElement(boundedText(receipts, 16000L)).jsonArray
            check(reads.size <= notices.size)
            reads.map { element ->
                val row = element.jsonObject
                check(row.text("student_id",36) == session.userId)
                val id = row.text("notification_id",36)
                check(notices.any { it.id == id })
                id
            }.toSet().also { check(it.size == reads.size) }
        }
        check(!session.isExpired())
        NoticeResponse.Loaded(notices.map { it.copy(read = it.id in readIds) })
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { NoticeResponse.Unavailable }
    /** Latest 50 visible unread IDs and sources, without titles or bodies. */
    suspend fun latestUnreadSources(): Map<String,String>? = try {
        val response = client.get(config.projectUrl + "/rest/v1/student_notifications") {
            auth()
            parameter("select", "id,source_type")
            parameter("order", "published_at.desc,id.asc")
            parameter("limit", 50)
        }
        check(response.status.isSuccess())
        val raw = boundedText(response, 16000L)
        val rows = Json.parseToJsonElement(raw).jsonArray
        check(rows.size <= 50)
        val ids = rows.map { it.jsonObject.text("id", 36) }
        check(ids.distinct().size == ids.size && ids.all { TeacherAccessContract.uuid.matches(it) })
        val reads = if (ids.isEmpty()) emptySet() else {
            val receipts = client.get(config.projectUrl + "/rest/v1/student_notification_reads") {
                auth()
                parameter("select", "notification_id,student_id")
                parameter("student_id", "eq." + session.userId)
                parameter("notification_id", "in.(" + ids.joinToString(",") + ")")
                parameter("limit", 50)
            }
            check(receipts.status.isSuccess())
            val receiptBody = boundedText(receipts, 16000L)
            val records = Json.parseToJsonElement(receiptBody).jsonArray
            check(records.size <= ids.size)
            records.map { record ->
                val row = record.jsonObject
                check(row.text("student_id", 36) == session.userId)
                row.text("notification_id", 36).also { check(it in ids) }
            }.toSet().also { check(it.size == records.size) }
        }
        check(!session.isExpired())
        rows.associate { row ->
            val item=row.jsonObject
            val source=item.text("source_type",30)
            check(source in setOf("manual","notice","test","material","question"))
            item.text("id",36) to source
        }.filterKeys { it !in reads }
    } catch (e: CancellationException) { throw e }
      catch (_: Exception) { null }

    suspend fun latestUnreadCount(): Int? = latestUnreadSources()?.size

    /** Insert only after a fresh RLS-filtered visibility check; keep original receipt time. */
    suspend fun markRead(noticeId: String): Boolean {
        return try {
            if (!TeacherAccessContract.uuid.matches(noticeId) || session.isExpired()) return false
            val visible = client.get(config.projectUrl+"/rest/v1/student_notifications") {
                auth()
                parameter("select","id")
                parameter("id","eq."+noticeId)
                parameter("limit",2)
            }
            if(!visible.status.isSuccess()) return false
            val row = Json.parseToJsonElement(boundedText(visible, 4096L)).jsonArray.singleOrNull()?.jsonObject
                ?: return false
            if(row.text("id",36) != noticeId || session.isExpired()) return false
            val saved = client.post(config.projectUrl+"/rest/v1/student_notification_reads") {
                auth()
                parameter("on_conflict","notification_id,student_id")
                header("Prefer","resolution=ignore-duplicates,return=minimal")
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("notification_id",noticeId); put("student_id",session.userId) }.toString())
            }
            if(!saved.status.isSuccess() || session.isExpired()) return false
            val confirmed = client.get(config.projectUrl+"/rest/v1/student_notification_reads") {
                auth()
                parameter("select","notification_id,student_id")
                parameter("notification_id","eq."+noticeId)
                parameter("student_id","eq."+session.userId)
                parameter("limit",2)
            }
            if(!confirmed.status.isSuccess() || session.isExpired()) return false
            val receipt = Json.parseToJsonElement(boundedText(confirmed, 4096L)).jsonArray.singleOrNull()?.jsonObject
                ?: return false
            receipt.text("notification_id",36) == noticeId && receipt.text("student_id",36) == session.userId
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { false }
    }

    /** Recheck notification visibility and its linked item before native navigation. */
    suspend fun visibleTest(notice: StudentNotice): String? = visibleTarget(notice, "test")
    suspend fun visibleMaterial(notice: StudentNotice): String? = visibleTarget(notice, "material")

    private suspend fun visibleTarget(notice: StudentNotice, source: String): String? = try {
        val target=notice.sourceId
        if(notice.source!=source || !TeacherAccessContract.uuid.matches(notice.id) || target==null || !TeacherAccessContract.uuid.matches(target) || session.isExpired()) null
        else {
            val response=client.get(config.projectUrl+"/rest/v1/student_notifications") {
                auth();parameter("select","id,source_type,source_id")
                parameter("id","eq."+notice.id);parameter("limit",2)
            }
            val row=if(response.status.isSuccess()) Json.parseToJsonElement(boundedText(response, 4096L)).jsonArray.singleOrNull()?.jsonObject else null
            if(row?.get("id")==JsonPrimitive(notice.id) && row["source_type"]==JsonPrimitive(source) &&
                row["source_id"]==JsonPrimitive(target) && !session.isExpired()) target else null
        }
    } catch(e:CancellationException){throw e}catch(_:Exception){null}

    fun close() = client.close()
}
