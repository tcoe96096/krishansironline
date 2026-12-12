package online.krishansir.shared.dashboard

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

internal data class DailyStudyRecord(val date:String,val minutes:Int,val opened:Int,val completed:Int,val tests:Int,val reviewed:Int)
internal data class StudyActivitySnapshot(val days:List<DailyStudyRecord>,val revisionPending:Boolean?)

internal class StudyActivityService(private val config:MobileAuthConfig,private val controller:StudentSessionController) {
    private val client=HttpClient {
        expectSuccess=false;followRedirects=false
        install(HttpTimeout){requestTimeoutMillis=15000;connectTimeoutMillis=8000}
    }
    private val root=config.projectUrl+"/rest/v1/"
    suspend fun owner()=controller.verifiedSession()?.takeUnless{it.isExpired()}?.userId
    private fun HttpRequestBuilder.auth(s:VerifiedStudentSession){
        check(!s.isExpired());header("apikey",config.publishableKey);bearerAuth(s.accessToken)
    }
    private suspend fun pending(s:VerifiedStudentSession):Boolean? {
        return try {
            val response=client.get(root+"student_mistake_notebook"){
                auth(s);parameter("select","student_id,id");parameter("student_id","eq."+s.userId)
                parameter("mastered","eq.false");parameter("limit",1)
            }
            if(!response.status.isSuccess())return null
            val bytes=response.bodyAsChannel().readRemaining(8193L).readByteArray()
            if(bytes.size>8192)return null
            val rows=Json.parseToJsonElement(bytes.decodeToString()).jsonArray
            if(rows.size>1||rows.any{it.jsonObject["student_id"]!=JsonPrimitive(s.userId)})null else rows.isNotEmpty()
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    suspend fun load(owner:String):StudyActivitySnapshot? {
        return try{
            val s=controller.verifiedSession()?.takeIf{it.userId==owner&&!it.isExpired()}?:return null
            val response=client.get(root+"student_daily_activity"){
                auth(s);parameter("select","student_id,activity_date,study_minutes,lessons_opened,lessons_completed,tests_completed,questions_reviewed")
                parameter("student_id","eq."+owner);parameter("order","activity_date.desc");parameter("limit",90)
            }
            if(!response.status.isSuccess())return null
            val bytes=response.bodyAsChannel().readRemaining(131073L).readByteArray()
            if(bytes.size>131072)return null
            val rows=Json.parseToJsonElement(bytes.decodeToString()).jsonArray
            if(rows.size>90)return null
            val days=rows.map{ element ->
                val row=element.jsonObject
                check(row["student_id"]==JsonPrimitive(owner))
                val date=row.getValue("activity_date").jsonPrimitive.content
                check(Regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$").matches(date))
                fun count(key:String)=row.getValue(key).jsonPrimitive.int.also{check(it>=0)}
                DailyStudyRecord(date,count("study_minutes"),count("lessons_opened"),count("lessons_completed"),count("tests_completed"),count("questions_reviewed"))
            }
            check(days.map{it.date}.distinct().size==days.size)
            val mistakes=pending(s)
            if(this.owner()!=owner||s.isExpired())null else StudyActivitySnapshot(days,mistakes)
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    fun close()=client.close()
}
