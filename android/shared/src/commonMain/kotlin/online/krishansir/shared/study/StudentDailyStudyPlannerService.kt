package online.krishansir.shared.study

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
import kotlin.random.Random
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

internal data class DailyStudyPlan(
    val studyDate:String,
    val goalMinutes:Int,
    val completedMinutes:Int,
    val completedTasks:Set<String>,
    val revision:String
)
internal data class DailyStudyPlanSnapshot(
    val today:DailyStudyPlan?,
    val recentDays:List<DailyStudyPlan>
)
internal sealed interface DailyStudyPlanSave {
    data class Saved(val plan:DailyStudyPlan):DailyStudyPlanSave
    data object Conflict:DailyStudyPlanSave
    data object Unavailable:DailyStudyPlanSave
}

internal fun kolkataDateFromEpochSeconds(epochSeconds:Long):String {
    val localDays=(epochSeconds+19800L)/86400L
    val z=localDays+719468L
    val era=z/146097L
    val dayOfEra=z-era*146097L
    val yearOfEra=(dayOfEra-dayOfEra/1460L+dayOfEra/36524L-dayOfEra/146096L)/365L
    val year=yearOfEra+era*400L
    val dayOfYear=dayOfEra-(365L*yearOfEra+yearOfEra/4L-yearOfEra/100L)
    val monthPrime=(5L*dayOfYear+2L)/153L
    val day=dayOfYear-(153L*monthPrime+2L)/5L+1L
    val month=monthPrime+(if(monthPrime<10L)3L else -9L)
    val actualYear=year+(if(month<=2L)1L else 0L)
    return actualYear.toString().padStart(4,'0')+"-"+
        month.toString().padStart(2,'0')+"-"+day.toString().padStart(2,'0')
}

@OptIn(ExperimentalTime::class)
internal class StudentDailyStudyPlannerService(
    private val config:MobileAuthConfig,
    private val session:VerifiedStudentSession,
    engine:HttpClientEngine?=null,
    private val nowEpochSeconds:()->Long={Clock.System.now().epochSeconds},
    private val revisionFactory:(()->String)?=null
) {
    private val client=if(engine!=null) HttpClient(engine) {
        expectSuccess=false
        followRedirects=false
        install(HttpTimeout){requestTimeoutMillis=15000;connectTimeoutMillis=8000;socketTimeoutMillis=15000}
    } else HttpClient {
        expectSuccess=false
        followRedirects=false
        install(HttpTimeout){requestTimeoutMillis=15000;connectTimeoutMillis=8000;socketTimeoutMillis=15000}
    }
    private val endpoint=config.projectUrl+"/rest/v1/student_daily_study_plans"
    private val fields="student_id,study_date,goal_minutes,completed_minutes,completed_tasks,revision"
    private val uuid=Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    private val allowedTasks=setOf("material","test","review")
    private val allowedGoals=setOf(15,30,45,60,90,120,180)

    private fun HttpRequestBuilder.auth() {
        check(!session.isExpired()&&uuid.matches(session.userId))
        header("apikey",config.publishableKey)
        bearerAuth(session.accessToken)
    }
    private fun parse(row:JsonObject):DailyStudyPlan {
        check(row["student_id"]?.jsonPrimitive?.contentOrNull==session.userId)
        val date=row["study_date"]?.jsonPrimitive?.contentOrNull?:error("Missing plan date")
        check(Regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$").matches(date))
        val goal=row["goal_minutes"]?.jsonPrimitive?.intOrNull?:error("Invalid goal")
        val completed=row["completed_minutes"]?.jsonPrimitive?.intOrNull?:error("Invalid completed minutes")
        check(goal in allowedGoals&&completed in 0..1440)
        val tasks=row["completed_tasks"]?.jsonArray?.map { it.jsonPrimitive.content }
            ?:error("Invalid completed tasks")
        check(tasks.size<=3&&tasks.distinct().size==tasks.size&&tasks.all{it in allowedTasks})
        val revision=row["revision"]?.jsonPrimitive?.contentOrNull?:error("Missing revision")
        check(uuid.matches(revision))
        return DailyStudyPlan(date,goal,completed,tasks.toSet(),revision)
    }
    private fun newRevision():String {
        val bytes=ByteArray(16)
        Random.Default.nextBytes(bytes)
        bytes[6]=((bytes[6].toInt() and 0x0f) or 0x40).toByte()
        bytes[8]=((bytes[8].toInt() and 0x3f) or 0x80).toByte()
        val hex=bytes.joinToString(""){(it.toInt() and 0xff).toString(16).padStart(2,'0')}
        return hex.substring(0,8)+"-"+hex.substring(8,12)+"-"+hex.substring(12,16)+"-"+hex.substring(16,20)+"-"+hex.substring(20,32)
    }

    suspend fun load():DailyStudyPlanSnapshot? {
        return try {
        if(session.isExpired())return null
        val today=kolkataDateFromEpochSeconds(nowEpochSeconds())
        val response=client.get(endpoint) {
            auth()
            parameter("select",fields)
            parameter("student_id","eq."+session.userId)
            parameter("study_date","lte."+today)
            parameter("order","study_date.desc")
            parameter("limit",7)
        }
        if(!response.status.isSuccess())return null
        val bytes=response.bodyAsChannel().readRemaining(32769L).readByteArray()
        if(bytes.size>32768)return null
        val rows=Json.parseToJsonElement(bytes.decodeToString()).jsonArray
        if(rows.size>7)return null
        val plans=rows.map{parse(it.jsonObject)}
        if(plans.map{it.studyDate}.distinct().size!=plans.size ||
            plans.any{it.studyDate>today} ||
            plans.zipWithNext().any{(a,b)->a.studyDate<=b.studyDate})return null
        if(session.isExpired())null else DailyStudyPlanSnapshot(plans.singleOrNull{it.studyDate==today},plans)
    } catch(e:CancellationException){throw e}
      catch(_:Exception){null}
    }

    suspend fun save(current:DailyStudyPlan?,goalMinutes:Int,completedMinutes:Int,completedTasks:Set<String>):DailyStudyPlanSave {
        return try {
        if(session.isExpired()||goalMinutes !in allowedGoals||completedMinutes !in 0..1440||
            completedTasks.size>3||completedTasks.any{it !in allowedTasks})return DailyStudyPlanSave.Unavailable
        val today=kolkataDateFromEpochSeconds(nowEpochSeconds())
        if(current!=null&&current.studyDate!=today)return DailyStudyPlanSave.Conflict
        if(current!=null&&!uuid.matches(current.revision))return DailyStudyPlanSave.Unavailable
        val revision=revisionFactory?.invoke()?:newRevision()
        val payload=buildJsonObject {
            put("student_id",session.userId)
            put("study_date",today)
            put("goal_minutes",goalMinutes)
            put("completed_minutes",completedMinutes)
            put("completed_tasks",JsonArray(completedTasks.sorted().map{JsonPrimitive(it)}))
            put("revision",revision)
        }.toString()
        val response=if(current==null)client.post(endpoint) {
            auth()
            parameter("select",fields)
            header("Prefer","return=representation")
            contentType(ContentType.Application.Json)
            setBody(payload)
        } else client.patch(endpoint) {
            auth()
            parameter("student_id","eq."+session.userId)
            parameter("study_date","eq."+today)
            parameter("revision","eq."+current.revision)
            parameter("select",fields)
            header("Prefer","return=representation")
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject {
                put("goal_minutes",goalMinutes)
                put("completed_minutes",completedMinutes)
                put("completed_tasks",JsonArray(completedTasks.sorted().map{JsonPrimitive(it)}))
                put("revision",revision)
            }.toString())
        }
        if(response.status==HttpStatusCode.Conflict||response.status==HttpStatusCode.PreconditionFailed)
            return DailyStudyPlanSave.Conflict
        if(!response.status.isSuccess())return DailyStudyPlanSave.Unavailable
        val bytes=response.bodyAsChannel().readRemaining(8193L).readByteArray()
        if(bytes.size>8192)return DailyStudyPlanSave.Unavailable
        val row=Json.parseToJsonElement(bytes.decodeToString()).jsonArray.singleOrNull()?.jsonObject
            ?:return DailyStudyPlanSave.Conflict
        val saved=parse(row)
        if(saved.studyDate!=today||saved.goalMinutes!=goalMinutes||saved.completedMinutes!=completedMinutes||
            saved.completedTasks!=completedTasks||saved.revision!=revision||session.isExpired())
            return DailyStudyPlanSave.Unavailable
        DailyStudyPlanSave.Saved(saved)
    } catch(e:CancellationException){throw e}
      catch(_:Exception){DailyStudyPlanSave.Unavailable}
    }

    fun close()=client.close()
}
