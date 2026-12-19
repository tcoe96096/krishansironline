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
internal data class SupportTicketMessage(val id:String,val ticketId:String,val senderId:String,val body:String,val createdAt:String)

internal class StudentSupportClient(private val config: MobileAuthConfig, private val session: VerifiedStudentSession,
    engine: HttpClientEngine? = null) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000; socketTimeoutMillis = 15000 }
    } else HttpClient {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000; socketTimeoutMillis = 15000 }
    }
    private val endpoint = config.projectUrl + "/rest/v1/support_tickets"
    private val messageEndpoint = config.projectUrl + "/rest/v1/support_ticket_messages"
    private val readEndpoint = config.projectUrl + "/rest/v1/support_ticket_message_reads"
    private val fields = "id,requester_id,category,subject,message,status,priority,reply,created_at,updated_at"
    private val messageFields = "id,ticket_id,sender_id,body,created_at"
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
    private fun message(row:JsonObject,ticketId:String):SupportTicketMessage {
        fun value(key:String,min:Int,max:Int)=row[key]?.jsonPrimitive?.takeIf{it.isString}?.contentOrNull
            ?.takeIf{it.length in min..max}?:error("Invalid support message")
        val id=value("id",36,36).also{check(uuid.matches(it))}
        val actualTicket=value("ticket_id",36,36).also{check(uuid.matches(it))}
        val sender=value("sender_id",36,36).also{check(uuid.matches(it))}
        val body=value("body",1,2000)
        val created=value("created_at",1,80)
        check(actualTicket==ticketId&&body.isNotBlank())
        return SupportTicketMessage(id,actualTicket,sender,body,created)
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

    suspend fun messages(ticketId:String,offset:Int=0):List<SupportTicketMessage>? {
        return try {
        require(uuid.matches(ticketId)&&offset in 0..10000)
        val response=client.get(messageEndpoint) {
            auth()
            parameter("select",messageFields)
            parameter("ticket_id","eq."+ticketId)
            parameter("order","created_at.asc,id.asc")
            parameter("limit",50)
            parameter("offset",offset)
        }
        if(!response.status.isSuccess())return null
        val raw=response.bodyAsChannel().readRemaining(131073L).readByteArray()
        if(raw.size>131072||session.isExpired())return null
        val rows=Json.parseToJsonElement(raw.decodeToString()).jsonArray
        if(rows.size>50)return null
        rows.map{message(it.jsonObject,ticketId)}.also{check(it.map{m->m.id}.distinct().size==it.size)}
    } catch(e:CancellationException){throw e}
      catch(_:Exception){null}
    }

    /** sender_id is never client supplied; the database defaults it to auth.uid(). */
    suspend fun sendMessage(ticketId:String,body:String):SupportTicketMessage? {
        return try {
        val text=body.trim()
        require(uuid.matches(ticketId)&&text.length in 1..2000)
        val response=client.post(messageEndpoint) {
            auth()
            parameter("select",messageFields)
            header("Prefer","return=representation")
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject{put("ticket_id",ticketId);put("body",text)}.toString())
        }
        if(!response.status.isSuccess())return null
        val raw=response.bodyAsChannel().readRemaining(8193L).readByteArray()
        if(raw.size>8192||session.isExpired())return null
        val saved=message(Json.parseToJsonElement(raw.decodeToString()).jsonArray.single().jsonObject,ticketId)
        saved.takeIf{it.senderId==session.userId&&it.body==text}
    } catch(e:CancellationException){throw e}
      catch(_:Exception){null}
    }

    /** Read receipts are only called when the owner-approved Production RLS migration is enabled. */
    suspend fun markRead(ticketId:String,messageIds:List<String>):Boolean {
        return try {
        val ids=messageIds.distinct()
        if(!uuid.matches(ticketId)||ids.isEmpty()||ids.size>50||ids.any{!uuid.matches(it)}||session.isExpired())return false
        val payload=JsonArray(ids.map{id->buildJsonObject{put("message_id",id)}})
        val saved=client.post(readEndpoint) {
            auth()
            parameter("on_conflict","message_id,reader_id")
            header("Prefer","resolution=ignore-duplicates,return=minimal")
            contentType(ContentType.Application.Json)
            setBody(payload.toString())
        }
        if(!saved.status.isSuccess()||session.isExpired())return false
        val receiptResponse=client.get(readEndpoint) {
            auth()
            parameter("select","message_id,reader_id")
            parameter("reader_id","eq."+session.userId)
            parameter("message_id","in.("+ids.joinToString(",")+")")
            parameter("limit",ids.size)
        }
        if(!receiptResponse.status.isSuccess()||session.isExpired())return false
        val raw=receiptResponse.bodyAsChannel().readRemaining(8193L).readByteArray()
        if(raw.size>8192)return false
        val rows=Json.parseToJsonElement(raw.decodeToString()).jsonArray
        val confirmed=rows.map{it.jsonObject}.map{
            val id=it["message_id"]?.jsonPrimitive?.contentOrNull?:error("Missing receipt")
            val reader=it["reader_id"]?.jsonPrimitive?.contentOrNull?:error("Missing reader")
            check(uuid.matches(id)&&reader==session.userId)
            id
        }.toSet()
        confirmed.containsAll(ids)
    } catch(e:CancellationException){throw e}
      catch(_:Exception){false}
    }

    fun close() = client.close()
}
