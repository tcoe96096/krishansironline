package online.krishansir.shared.auth

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*

internal data class OwnStudentProfile(val name: String,val category: String,val classLevel: String?,
    val school: String?,val board: String?,val exams: List<String>,val state: String?,val district: String?)
internal sealed interface ProfileResponse {
    data class Verified(val profile: OwnStudentProfile): ProfileResponse
    data object Denied: ProfileResponse
    data object Unavailable: ProfileResponse
}
internal object StudentProfileContract {
    fun parse(row: JsonObject,owner: String): OwnStudentProfile? {
        fun field(key: String,max: Int=200): String? =
            (row[key] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
                ?.takeIf { it.isNotBlank() && it.length<=max && it.none { c -> c.isISOControl() } }
        if(field("user_id")!=owner || field("approval_status")!="approved" ||
            field("account_status")!="active" || row["deleted_at"]!=JsonNull) return null
        val name=field("student_name",120) ?: return null
        val category=field("learner_type") ?: "school"
        if(category !in setOf("school","competitive","higher","general")) return null
        val level=field("class_level")
        if(category=="school" && level !in (6..12).map { it.toString() }) return null
        val more=row["additional_target_exams"]
        val extras=when(more) {
            null,JsonNull -> emptyList()
            is JsonArray -> {
                if(more.size>30) return null
                more.map { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.contentOrNull
                    ?.takeIf { s -> s.isNotBlank() && s.length<=120 && s.none { c -> c.isISOControl() } } ?: return null }
            }
            else -> return null
        }
        return OwnStudentProfile(name,category,level,field("school_name"),field("education_board"),
            (listOfNotNull(field("target_exam",120))+extras).distinct(),field("state",80),field("district",80))
    }
}
internal class StudentProfileClient(private val config: MobileAuthConfig,engine: HttpClientEngine?,
    private val session: VerifiedStudentSession) {
    private val client=if (engine != null) HttpClient(engine) {
        expectSuccess=false
        followRedirects=false
        install(HttpTimeout) { requestTimeoutMillis=15000; connectTimeoutMillis=10000 }
    } else HttpClient {
        expectSuccess=false
        followRedirects=false
        install(HttpTimeout) { requestTimeoutMillis=15000; connectTimeoutMillis=10000 }
    }
    suspend fun load(): ProfileResponse {
        if(session.isExpired()) return ProfileResponse.Denied
        return try {
            val response=client.get(config.projectUrl+"/rest/v1/student_profiles") {
                header("apikey",config.publishableKey)
                bearerAuth(session.accessToken)
                parameter("select","user_id,student_name,learner_type,class_level,school_name,education_board,target_exam,additional_target_exams,state,district,approval_status,account_status,deleted_at")
                parameter("user_id","eq."+session.userId)
                parameter("limit",2)
            }
            if(response.status.value in listOf(401,403)) return ProfileResponse.Denied
            if(!response.status.isSuccess()) return ProfileResponse.Unavailable
            val body=response.bodyAsText()
            if(body.length>64000) return ProfileResponse.Unavailable
            val row=Json.parseToJsonElement(body).jsonArray.singleOrNull()?.jsonObject ?: return ProfileResponse.Denied
            val profile=StudentProfileContract.parse(row,session.userId) ?: return ProfileResponse.Denied
            if(session.isExpired()) ProfileResponse.Denied else ProfileResponse.Verified(profile)
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { ProfileResponse.Unavailable }
    }
    fun close()=client.close()
}
