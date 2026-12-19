package online.krishansir.shared.auth

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds

internal val registrationStates = listOf("Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chandigarh","Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa","Gujarat","Haryana","Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka","Kerala","Ladakh","Lakshadweep","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Puducherry","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttarakhand","Uttar Pradesh","West Bengal")
internal val registrationCategories = setOf("school","competitive","higher","general")

internal data class LearnerRegistrationDraft(
    val name: String, val category: String, val grade: String, val roll: String, val school: String,
    val exams: List<String>, val board: String, val course: String, val institution: String, val interest: String,
    val state: String, val district: String, val mobile: String, val contactKind: String,
    val adultAuthorized: Boolean, val whatsapp: Boolean, val consent: Boolean
) {
    fun payload(categories: Set<String>, allowedExams: Set<String>): JsonObject? {
        if (category !in registrationCategories || category !in categories || name.trim().length !in 1..120 ||
            state !in registrationStates || district.trim().length !in 1..80 ||
            district.any { it.isDigit() || it in "@/\\" || it.isISOControl() } ||
            !Regex("^[6-9][0-9]{9}$").matches(mobile) || !adultAuthorized || !consent ||
            contactKind !in setOf("guardian","adult_self") || (category == "school" && contactKind != "guardian") ||
            (category == "school" && grade !in (6..12).map(Int::toString)) ||
            (category == "higher" && course.isBlank()) ||
            (category == "competitive" && (exams.isEmpty() || exams.size > 11 || exams.distinct().size != exams.size || exams.any { it !in allowedExams })) ||
            listOf(roll,school,board,course,institution,interest).any { it.length > 200 || it.any(Char::isISOControl) }) return null
        fun optional(s: String): JsonElement = s.trim().takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull
        return buildJsonObject {
            put("p_name",name.trim()); put("p_category",category)
            put("p_class",if(category == "school") JsonPrimitive(grade) else JsonNull)
            put("p_roll",if(category == "school") optional(roll) else JsonNull)
            put("p_school",if(category == "school") optional(school) else JsonNull)
            put("p_exams",JsonArray(if(category == "competitive") exams.map(::JsonPrimitive) else emptyList()))
            put("p_board",optional(board)); put("p_course",optional(course)); put("p_institution",optional(institution)); put("p_interest",optional(interest))
            put("p_consent",consent); put("p_mobile","+91"+mobile); put("p_contact_kind",contactKind)
            put("p_whatsapp_consent",whatsapp); put("p_adult_authorized",adultAuthorized)
            put("p_state",state); put("p_district",district.trim())
        }
    }
}

/** Separate, memory-only registration identity. Never usable for protected student APIs. */
internal class GoogleLearnerRegistrationClient(private val config: MobileAuthConfig, engine: HttpClientEngine? = null) {
    private val client = if(engine != null) HttpClient(engine) {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false; followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private var token: String? = null
    private var userId: String? = null
    private var deadline: kotlin.time.TimeMark? = null
    private var allowedCategories = emptySet<String>()
    private var allowedExams = emptySet<String>()
    private fun HttpRequestBuilder.auth(access: String) { header("apikey",config.publishableKey); bearerAuth(access) }
    private fun current(): String? = token?.takeIf { deadline?.hasPassedNow() == false }
    private suspend fun revoke(access: String) {
        try { client.post(config.projectUrl+"/auth/v1/logout") { auth(access); parameter("scope","local") } }
        catch(e: CancellationException) { throw e } catch(_: Exception) { }
    }
    suspend fun clear() {
        val old = token
        token = null; userId = null; deadline = null; allowedCategories = emptySet(); allowedExams = emptySet()
        old?.let { withContext(NonCancellable) { revoke(it) } }
    }
    suspend fun authorize(browser: GoogleBrowserHandoff): Boolean {
        clear()
        val flow = GooglePkceFlow(config)
        var temporary: String? = null
        var accepted = false
        return try {
            val material = browser.material() ?: return false
            val url = flow.begin(material.verifier,material.challenge,material.nonce,GoogleAccountTarget.Student)
            val callback = kotlinx.coroutines.withTimeoutOrNull(300000L) { browser.authorize(url) } ?: return false
            val request = flow.accept(callback) ?: return false
            if(!request.claim()) return false
            val now = TimeSource.Monotonic.markNow()
            val exchange = client.post(config.projectUrl+"/auth/v1/token") {
                header("apikey",config.publishableKey); parameter("grant_type","pkce")
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("auth_code",request.code); put("code_verifier",request.verifier) }.toString())
            }
            if(!exchange.status.isSuccess()) return false
            val payload = Json.parseToJsonElement(exchange.bodyAsText()).jsonObject
            val access = payload["access_token"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() && it.length <= 16384 } ?: return false
            temporary = access
            val lifetime = payload["expires_in"]?.jsonPrimitive?.longOrNull?.takeIf { it in 1L..86400L } ?: return false
            val expiry = now + lifetime.seconds
            val identity = client.get(config.projectUrl+"/auth/v1/user") { auth(access) }
            if(!identity.status.isSuccess()) return false
            val user = Json.parseToJsonElement(identity.bodyAsText()).jsonObject
            val id = user["id"]?.jsonPrimitive?.contentOrNull?.takeIf { TeacherAccessContract.uuid.matches(it) } ?: return false
            val verified = (user["identities"] as? JsonArray)?.any { row ->
                val obj = row as? JsonObject ?: return@any false
                val data = obj["identity_data"] as? JsonObject ?: return@any false
                obj["provider"]?.jsonPrimitive?.contentOrNull == "google" && data["email_verified"]?.jsonPrimitive?.contentOrNull == "true"
            } == true
            if(!verified) return false
            val admin = client.post(config.projectUrl+"/rest/v1/rpc/is_admin") {
                auth(access); contentType(ContentType.Application.Json); setBody("{}")
            }
            if(!admin.status.isSuccess() || Json.parseToJsonElement(admin.bodyAsText()) != JsonPrimitive(false)) return false
            val profiles = client.get(config.projectUrl+"/rest/v1/student_profiles") {
                auth(access); parameter("select","user_id"); parameter("user_id","eq."+id); parameter("limit",2)
            }
            if(!profiles.status.isSuccess() || Json.parseToJsonElement(profiles.bodyAsText()).jsonArray.isNotEmpty() || expiry.hasPassedNow()) return false
            token = access; userId = id; deadline = expiry
            accepted = true
            true
        } catch(e: CancellationException) { throw e } catch(_: Exception) { false }
        finally {
            flow.cancel()
            if(!accepted) temporary?.let { withContext(NonCancellable) { revoke(it) } }
        }
    }
    suspend fun categories(): Set<String>? { return try {
        val access = current() ?: return null
        val response = client.post(config.projectUrl+"/rest/v1/rpc/ksol_registration_categories") {
            auth(access); contentType(ContentType.Application.Json); setBody("{}")
        }
        if(!response.status.isSuccess()) null else {
            val rows = Json.parseToJsonElement(response.bodyAsText()).jsonArray
            require(rows.size <= 20)
            rows.mapNotNull { item ->
                val row = item.jsonObject
                row["category"]?.jsonPrimitive?.contentOrNull?.takeIf { it in registrationCategories && row["enabled"] == JsonPrimitive(true) }
            }.toSet().also { allowedCategories = it }
        }
    } catch(e: CancellationException) { throw e } catch(_: Exception) { null } }

    suspend fun examTargets(): Set<String>? { return try {
        val access = current() ?: return null
        val response = client.get(config.projectUrl+"/rest/v1/teacher_exam_master") {
            auth(access); parameter("select","scope_key,active"); parameter("active","eq.true"); parameter("limit",500)
        }
        if(!response.status.isSuccess()) null else {
            val rows = Json.parseToJsonElement(response.bodyAsText()).jsonArray
            require(rows.size < 500)
            val legacy = mapOf("htet" to listOf("HTET"),"ctet" to listOf("CTET"),"ugc-net-political-science" to listOf("UGC NET / JRF"),
                "ugc-net-education" to listOf("UGC NET / JRF"),"upsc-hpsc" to listOf("UPSC","HPSC"),"teacher-recruitment" to listOf("Teaching Recruitment"),
                "railways" to listOf("Railway"),"ssc" to listOf("SSC"),"state-pcs" to listOf("HPSC"),"banking" to listOf("Banking"),"haryana-cet" to listOf("Haryana CET"))
            rows.flatMap { item ->
                val row = item.jsonObject
                val key = row["scope_key"]?.jsonPrimitive?.contentOrNull
                if(row["active"] != JsonPrimitive(true) || key == null || !Regex("^exam:[a-z0-9][a-z0-9-]{0,62}$").matches(key)) emptyList()
                else legacy[key.removePrefix("exam:")] ?: listOf(key)
            }.toSet().also { allowedExams = it }
        }
    } catch(e: CancellationException) { throw e } catch(_: Exception) { null } }

    /** Existing production RPC; never direct insert into profiles or change roles. */
    suspend fun submit(draft: LearnerRegistrationDraft): Boolean { return try {
        val access = current() ?: return false
        val id = userId ?: return false
        val body = draft.payload(allowedCategories,allowedExams) ?: return false
        val response = client.post(config.projectUrl+"/rest/v1/rpc/ksol_register_google_learner_region") {
            auth(access); contentType(ContentType.Application.Json); setBody(body.toString())
        }
        if(!response.status.isSuccess()) return false
        val profile = client.get(config.projectUrl+"/rest/v1/student_profiles") {
            auth(access); parameter("select","user_id,approval_status,account_status,deleted_at"); parameter("user_id","eq."+id); parameter("limit",2)
        }
        if(!profile.status.isSuccess()) return false
        val row = Json.parseToJsonElement(profile.bodyAsText()).jsonArray.singleOrNull()?.jsonObject ?: return false
        row["user_id"] == JsonPrimitive(id) && row["deleted_at"] == JsonNull &&
            StudentLoginContract.isActive(row["approval_status"]?.jsonPrimitive?.contentOrNull,row["account_status"]?.jsonPrimitive?.contentOrNull,null)
    } catch(e: CancellationException) { throw e } catch(_: Exception) { false } }

    fun close() { token = null; userId = null; deadline = null; client.close() }
}
