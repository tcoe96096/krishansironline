package online.krishansir.shared.auth

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*

internal data class OwnStudentProfile(
    val name: String,
    val category: String,
    val classLevel: String?,
    val school: String?,
    val board: String?,
    val exams: List<String>,
    val state: String?,
    val district: String?,
    val updatedAt: String? = null,
    val rollNo: String? = null,
    val course: String? = null,
    val institution: String? = null,
    val learningInterest: String? = null
)
internal data class WhatsAppPreference(val optedIn: Boolean, val maskedMobile: String? = null, val contactKind: String? = null)
internal enum class ProfileEditResult { Saved, Conflict, ActiveTest, Denied, Invalid, Unavailable }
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
        return OwnStudentProfile(
            name = name,
            category = category,
            classLevel = if (category == "school") level else null,
            school = if (category == "school") field("school_name", 160) else null,
            board = if (category == "school") field("education_board", 40) else null,
            exams = if (category == "competitive") (listOfNotNull(field("target_exam", 120)) + extras).distinct() else emptyList(),
            state = field("state", 80),
            district = field("district", 80),
            updatedAt = field("updated_at", 80),
            rollNo = if (category == "school") field("roll_no", 40) else null,
            course = if (category == "higher") field("course", 120) else null,
            institution = if (category == "higher") field("institution_name", 160) else null,
            learningInterest = if (category == "general") field("learning_interest", 160) else null
        )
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
                parameter("select","user_id,student_name,learner_type,class_level,roll_no,school_name,education_board,target_exam,additional_target_exams,course,institution_name,learning_interest,state,district,updated_at,approval_status,account_status,deleted_at")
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
    private suspend fun rpc(name: String, body: JsonObject): Pair<ProfileEditResult,JsonElement?> {
        if(session.isExpired()) return ProfileEditResult.Denied to null
        return try {
            val response=client.post(config.projectUrl+"/rest/v1/rpc/"+name) {
                header("apikey",config.publishableKey); bearerAuth(session.accessToken)
                contentType(ContentType.Application.Json); setBody(body.toString())
            }
            val raw=response.bodyAsText()
            if(raw.length>64000 || session.isExpired()) return ProfileEditResult.Unavailable to null
            if(!response.status.isSuccess()) {
                val code=runCatching { Json.parseToJsonElement(raw).jsonObject["code"]?.jsonPrimitive?.contentOrNull }.getOrNull()
                return when(code) {
                    "40001" -> ProfileEditResult.Conflict
                    "55000" -> ProfileEditResult.ActiveTest
                    "42501" -> ProfileEditResult.Denied
                    else -> ProfileEditResult.Unavailable
                } to null
            }
            ProfileEditResult.Saved to Json.parseToJsonElement(raw)
        } catch(e: CancellationException) { throw e } catch(_: Exception) { ProfileEditResult.Unavailable to null }
    }
    suspend fun saveRegion(profile: OwnStudentProfile, state: String, district: String): ProfileEditResult {
        val version=profile.updatedAt ?: return ProfileEditResult.Conflict
        val area=district.trim()
        if(state !in registrationStates && state.isNotEmpty() || state.isEmpty() && area.isNotEmpty() ||
            area.length>80 || area.any { it.isDigit() || it.isISOControl() || it in "@/\\" }) return ProfileEditResult.Invalid
        val expectedState=state.ifBlank { null }
        val expectedDistrict=area.ifBlank { null }
        val (status,body)=rpc("ksol_update_my_region",buildJsonObject {
            put("p_state",expectedState); put("p_district",expectedDistrict); put("p_expected_updated_at",version)
        })
        if(status != ProfileEditResult.Saved) return status
        val row=body as? JsonObject ?: return ProfileEditResult.Unavailable
        return if(row["state"]==JsonPrimitive(expectedState) && row["district"]==JsonPrimitive(expectedDistrict))
            ProfileEditResult.Saved else ProfileEditResult.Unavailable
    }
    suspend fun saveExams(profile: OwnStudentProfile, choices: List<String>): ProfileEditResult {
        val version=profile.updatedAt ?: return ProfileEditResult.Conflict
        if(profile.category!="competitive" || choices.size !in 1..11 || choices.distinct().size!=choices.size ||
            choices.any { it.isBlank() || it.length>120 || it.any(Char::isISOControl) }) return ProfileEditResult.Invalid
        val (status,body)=rpc("ksol_update_my_target_exams",buildJsonObject {
            put("p_exams",JsonArray(choices.map(::JsonPrimitive))); put("p_expected_updated_at",version)
        })
        if(status!=ProfileEditResult.Saved) return status
        return if(body==JsonArray(choices.map(::JsonPrimitive))) ProfileEditResult.Saved else ProfileEditResult.Unavailable
    }
    /** Only active public targets; existing targets are separately retained by the editor. */
    suspend fun activeTargets(): Set<String>? {
        if(session.isExpired()) return null
        return try {
            val response=client.get(config.projectUrl+"/rest/v1/teacher_exam_master") {
                header("apikey",config.publishableKey); bearerAuth(session.accessToken)
                parameter("select","scope_key,active"); parameter("active","eq.true"); parameter("limit",500)
            }
            if(!response.status.isSuccess()) return null
            val raw=response.bodyAsText()
            if(raw.length>256000) return null
            val rows=Json.parseToJsonElement(raw).jsonArray
            if(rows.size>=500) return null
            val legacy=mapOf("htet" to listOf("HTET"),"ctet" to listOf("CTET"),"ugc-net-political-science" to listOf("UGC NET / JRF"),
                "ugc-net-education" to listOf("UGC NET / JRF"),"upsc-hpsc" to listOf("UPSC","HPSC"),"teacher-recruitment" to listOf("Teaching Recruitment"),
                "railways" to listOf("Railway"),"ssc" to listOf("SSC"),"state-pcs" to listOf("HPSC"),"banking" to listOf("Banking"),"haryana-cet" to listOf("Haryana CET"))
            rows.flatMap { item ->
                val row=item.jsonObject
                val key=row["scope_key"]?.jsonPrimitive?.contentOrNull
                if(row["active"]!=JsonPrimitive(true) || key==null || !Regex("^exam:[a-z0-9][a-z0-9-]{0,62}$").matches(key)) emptyList()
                else legacy[key.removePrefix("exam:")] ?: listOf(key)
            }.toSet()+setOf("Other")
        } catch(e: CancellationException) { throw e } catch(_: Exception) { null }
    }
    suspend fun whatsappPreference(): WhatsAppPreference? {
        val (status,body)=rpc("ksol_whatsapp_contact_status",buildJsonObject { put("p_student_id",session.userId) })
        if(status!=ProfileEditResult.Saved || session.isExpired()) return null
        return try {
            val rows=body?.jsonArray ?: return null
            if(rows.isEmpty()) return WhatsAppPreference(false)
            val row=rows.single().jsonObject
            val kind=row["contact_kind"]?.jsonPrimitive?.contentOrNull
            val masked=row["masked_mobile"]?.jsonPrimitive?.contentOrNull
            if(row["opted_in"]!=JsonPrimitive(true) || kind !in setOf("guardian","adult_self") ||
                masked==null || !Regex("^\\+91 •{6}[0-9]{4}$").matches(masked)) null
            else WhatsAppPreference(true,masked,kind)
        } catch(_: Exception) { null }
    }
    /** The setter returns void, so confirm with the separate masked-status endpoint. */
    suspend fun saveWhatsApp(profile: OwnStudentProfile, mobile: String?, kind: String?, consent: Boolean): WhatsAppPreference? {
        if(consent && (mobile==null || !Regex("^[6-9][0-9]{9}$").matches(mobile) ||
            kind !in setOf("guardian","adult_self") || (profile.category=="school" && kind!="guardian"))) return null
        if(!consent && (mobile!=null || kind!=null)) return null
        if(session.isExpired()) return null
        return try {
            val response=client.post(config.projectUrl+"/rest/v1/rpc/ksol_set_my_whatsapp_contact") {
                header("apikey",config.publishableKey); bearerAuth(session.accessToken)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("p_mobile",mobile?.let { "+91"+it }); put("p_kind",kind); put("p_consent",consent)
                }.toString())
            }
            if(!response.status.isSuccess() || session.isExpired()) return null
            whatsappPreference()?.takeIf { it.optedIn==consent && (!consent ||
                (it.contactKind==kind && it.maskedMobile?.endsWith(mobile!!.takeLast(4))==true)) }
        } catch(e: CancellationException) { throw e } catch(_: Exception) { null }
    }
    fun close()=client.close()
}
