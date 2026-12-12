package online.krishansir.shared.study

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
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

internal data class MistakeEntry(val id:String,val testId:String,val index:Int,val question:JsonElement,
    val options:JsonElement,val previous:Int,val correct:Int,val explanation:JsonElement?,val mastered:Boolean) {
    fun text(value:JsonElement?,language:String):String? {
        fun plain(v:JsonElement?):String?=(v as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.takeIf { it.isNotBlank() && it.length<=16000 }
        return plain(value) ?: (value as? JsonObject)?.let { plain(it[language]) ?: plain(it[if(language=="hi")"en" else "hi"]) }
    }
    fun optionsFor(language:String):List<String>? {
        val array=(options as? JsonArray) ?: (options as? JsonObject)?.let { (it[language] as? JsonArray) ?: (it[if(language=="hi")"en" else "hi"] as? JsonArray) }
        if(array==null || array.size !in 2..12 || correct !in array.indices || previous !in array.indices) return null
        return array.map { text(it,language) ?: return null }
    }
}
internal sealed interface MistakePage {
    data class Loaded(val items:List<MistakeEntry>):MistakePage
    data object ActiveExam:MistakePage
    data object Unavailable:MistakePage
}
internal class MistakeNotebookService(private val config:MobileAuthConfig,private val controller:StudentSessionController) {
    private val client=HttpClient {
        expectSuccess=false;followRedirects=false
        install(HttpTimeout) { requestTimeoutMillis=15000;connectTimeoutMillis=8000 }
    }
    private val endpoint=config.projectUrl+"/rest/v1/student_mistake_notebook"
    suspend fun owner()=controller.verifiedSession()?.takeUnless { it.isExpired() }?.userId
    private suspend fun session(owner:String)=controller.verifiedSession()?.takeIf { it.userId==owner && !it.isExpired() }
    private fun HttpRequestBuilder.auth(s:VerifiedStudentSession) {
        check(!s.isExpired());header("apikey",config.publishableKey);bearerAuth(s.accessToken)
    }
    private suspend fun active(s:VerifiedStudentSession):Boolean? {
        val response=client.get(config.projectUrl+"/rest/v1/test_attempts") {
            auth(s);parameter("select","student_id,id");parameter("student_id","eq."+s.userId)
            parameter("status","eq.in_progress");parameter("expires_at","gt.now");parameter("limit",1)
        }
        if(!response.status.isSuccess())return null
        val bytes=response.bodyAsChannel().readRemaining(8193L).readByteArray()
        if(bytes.size>8192)return null
        val rows=Json.parseToJsonElement(bytes.decodeToString()).jsonArray
        if(rows.size>1 || rows.any { it.jsonObject["student_id"]!=JsonPrimitive(s.userId) })return null
        return rows.isNotEmpty()
    }
    suspend fun examState(owner:String):Boolean? = try {
        val s=session(owner)
        if(s==null)null else active(s)?.takeIf { this.owner()==owner }
    }catch(e:CancellationException){throw e}catch(_:Exception){null}
    suspend fun load(owner:String,offset:Int):MistakePage {
        if(offset !in 0..100000)return MistakePage.Unavailable
        return try {
            val s=session(owner)?:return MistakePage.Unavailable
            when(active(s)) {
                true -> return MistakePage.ActiveExam
                null -> return MistakePage.Unavailable
                false -> Unit
            }
            val response=client.get(endpoint) {
                auth(s);parameter("select","id,student_id,test_id,question_index,question_snapshot,selected_option,correct_option,explanation,mastered")
                parameter("student_id","eq."+owner);parameter("order","created_at.desc,id.asc");parameter("limit",20);parameter("offset",offset)
            }
            if(!response.status.isSuccess())return MistakePage.Unavailable
            val bytes=response.bodyAsChannel().readRemaining(1000001L).readByteArray()
            if(bytes.size>1000000)return MistakePage.Unavailable
            val rows=Json.parseToJsonElement(bytes.decodeToString()).jsonArray
            if(rows.size>20)return MistakePage.Unavailable
            val parsed=rows.map { element ->
                val row=element.jsonObject
                check(row["student_id"]==JsonPrimitive(owner))
                val id=row.getValue("id").jsonPrimitive.content
                val test=row.getValue("test_id").jsonPrimitive.content
                val index=row.getValue("question_index").jsonPrimitive.int
                val previous=row.getValue("selected_option").jsonPrimitive.int
                val correct=row.getValue("correct_option").jsonPrimitive.int
                check(TeacherAccessContract.uuid.matches(id)&&test.length in 1..200&&index in 0..10000&&previous!=correct)
                val snapshot=row.getValue("question_snapshot").jsonObject
                MistakeEntry(id,test,index,snapshot.getValue("question"),snapshot.getValue("options"),previous,correct,
                    row["explanation"],row.getValue("mastered").jsonPrimitive.boolean)
            }
            check(parsed.map { it.id }.distinct().size==parsed.size)
            when {
                this.owner()!=owner -> MistakePage.Unavailable
                active(s)==false -> MistakePage.Loaded(parsed)
                else -> MistakePage.Unavailable
            }
        }catch(e:CancellationException){throw e}catch(_:Exception){MistakePage.Unavailable}
    }
    @OptIn(ExperimentalTime::class)
    suspend fun setMastered(owner:String,id:String,mastered:Boolean):Boolean {
        if(!TeacherAccessContract.uuid.matches(id))return false
        return try {
            val s=session(owner)?:return false
            if(active(s)!=false)return false
            val response=client.patch(endpoint) {
                auth(s);parameter("id","eq."+id);parameter("student_id","eq."+owner)
                parameter("select","id,student_id,mastered");header("Prefer","return=representation")
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("mastered",mastered);put("mastered_at",if(mastered) Clock.System.now().toString() else null) }.toString())
            }
            if(!response.status.isSuccess())return false
            val bytes=response.bodyAsChannel().readRemaining(8193L).readByteArray()
            if(bytes.size>8192)return false
            val row=Json.parseToJsonElement(bytes.decodeToString()).jsonArray.singleOrNull()?.jsonObject?:return false
            row["id"]==JsonPrimitive(id)&&row["student_id"]==JsonPrimitive(owner)&&row["mastered"]==JsonPrimitive(mastered)&&this.owner()==owner
        }catch(e:CancellationException){throw e}catch(_:Exception){false}
    }
    fun close()=client.close()
}
