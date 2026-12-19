package online.krishansir.shared.support

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession

internal val ticketCategories = listOf("academic", "exam", "account", "technical", "other")
internal data class SupportTicket(val id: String, val category: String, val subject: String, val message: String,
    val status: String, val priority: String, val reply: String, val createdAt: String, val updatedAt: String)

internal class StudentSupportClient(private val config: MobileAuthConfig, private val session: VerifiedStudentSession,
    engine: HttpClientEngine? = null) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private val endpoint = config.projectUrl + "/rest/v1/support_tickets"
    private val fields = "id,requester_id,category,subject,message,status,priority,reply,created_at,updated_at"
    private val uuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    private fun HttpRequestBuilder.auth() {
        check(!session.isExpired() && uuid.matches(session.userId))
        header("apikey", config.publishableKey)
        bearerAuth(session.accessToken)
    }
    private fun ticket(row: JsonObject): SupportTicket {
        fun value(key: String, min: Int, max: Int) =
            row.getValue(key).jsonPrimitive.takeIf { it.isString }?.content?.takeIf { it.length in min..max }
                ?: error("Invalid support ticket")
        check(value("requester_id",36,36) == session.userId)
        val id = value("id",36,36).also { check(uuid.matches(it)) }
        val category = value("category",1,30).also { check(it in ticketCategories) }
        val status = value("status",1,20).also { check(it in setOf("open","in_progress","resolved")) }
        val priority = value("priority",1,20).also { check(it in setOf("normal","high","urgent")) }
        return SupportTicket(id,category,value("subject",3,240),value("message",5,4000),status,priority,
            value("reply",0,4000),value("created_at",1,80),value("updated_at",1,80))
    }
    suspend fun history(offset: Int): List<SupportTicket>? = try {
        require(offset in 0..10000)
        val response = client.get(endpoint) {
            auth()
            parameter("select",fields)
            parameter("requester_id","eq."+session.userId)
            parameter("order","created_at.desc,id.desc")
            parameter("limit",20)
            parameter("offset",offset)
        }
        check(response.status.isSuccess())
        val raw = response.bodyAsChannel().readRemaining(512001L).readByteArray()
        check(raw.size <= 512000 && !session.isExpired())
        val rows = Json.parseToJsonElement(raw.decodeToString()).jsonArray
        check(rows.size <= 20)
        rows.map { ticket(it.jsonObject) }.also { check(it.map { t -> t.id }.distinct().size == it.size) }
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { null }

    /** Server defaults and RLS own the requester, status, priority and reply; no privileged columns sent. */
    suspend fun submit(category: String, subject: String, message: String): SupportTicket? = try {
        val title = subject.trim()
        val body = message.trim()
        require(category in ticketCategories && title.length in 3..120 && body.length in 5..2000)
        val response = client.post(endpoint) {
            auth()
            parameter("select", fields)
            header("Prefer","return=representation")
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject { put("category", category); put("subject", title); put("message", body) }.toString())
        }
        check(response.status.isSuccess())
        val raw = response.bodyAsChannel().readRemaining(32769L).readByteArray()
        check(raw.size <= 32768 && !session.isExpired())
        val saved = ticket(Json.parseToJsonElement(raw.decodeToString()).jsonArray.single().jsonObject)
        check(saved.category == category && saved.subject == title && saved.message == body)
        saved
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { null }

    fun close() = client.close()
}
