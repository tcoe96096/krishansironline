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
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource

internal val registrationStates = listOf(
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
    "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
    "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
)

internal val registrationCategories = setOf("school", "competitive", "higher", "general")
internal val registrationCategoryOrder = listOf("school", "competitive", "higher", "general")
internal val registrationBoards = listOf("HBSE", "CBSE", "ICSE", "NIOS", "Other")
internal val registrationDefaultExams = listOf(
    "UPSC", "HPSC", "SSC", "UGC NET / JRF", "HTET", "CTET",
    "Haryana CET", "Teaching Recruitment", "Banking", "Railway", "Other"
)

internal val legacyExamScopeMapping = mapOf(
    "htet" to listOf("HTET"),
    "ctet" to listOf("CTET"),
    "ugc-net-political-science" to listOf("UGC NET / JRF"),
    "ugc-net-education" to listOf("UGC NET / JRF"),
    "upsc-hpsc" to listOf("UPSC", "HPSC"),
    "teacher-recruitment" to listOf("Teaching Recruitment"),
    "railways" to listOf("Railway"),
    "ssc" to listOf("SSC"),
    "state-pcs" to listOf("HPSC"),
    "banking" to listOf("Banking"),
    "haryana-cet" to listOf("Haryana CET")
)

internal fun isValidRegistrationDistrict(district: String): Boolean {
    val trimmed = district.trim()
    return trimmed.length in 1..80 &&
        trimmed.none { it.isDigit() || it in "@/\\" || it.isISOControl() }
}

internal enum class GoogleRegistrationAuthResult {
    Authorized,
    Cancelled,
    UnverifiedGoogle,
    AdminOrStaffAccount,
    DuplicateExistingProfile,
    RateLimited,
    Unavailable
}

internal enum class GoogleRegistrationSubmitResult {
    Confirmed,
    DuplicateAccount,
    DeniedOrIneligible,
    RateLimited,
    InvalidInput,
    Unavailable
}

internal data class LearnerRegistrationDraft(
    val name: String,
    val category: String,
    val grade: String,
    val roll: String,
    val school: String,
    val exams: List<String>,
    val board: String,
    val course: String,
    val institution: String,
    val interest: String,
    val state: String,
    val district: String,
    val mobile: String,
    val contactKind: String,
    val adultAuthorized: Boolean,
    val whatsapp: Boolean,
    val consent: Boolean
) {
    fun step1Valid(categories: Set<String>, allowedExams: Set<String>): Boolean {
        if (category !in registrationCategories || category !in categories) return false
        if (name.trim().length !in 1..120 || name.any(Char::isISOControl)) return false
        if (state !in registrationStates || !isValidRegistrationDistrict(district)) return false
        return when (category) {
            "school" ->
                grade in (6..12).map(Int::toString) &&
                    roll.trim().length <= 40 && roll.none(Char::isISOControl) &&
                    school.trim().length <= 160 && school.none(Char::isISOControl) &&
                    (board.isBlank() || board.trim() in registrationBoards)
            "competitive" ->
                exams.isNotEmpty() && exams.size <= 11 &&
                    exams.distinct().size == exams.size &&
                    exams.all { it in allowedExams }
            "higher" ->
                course.trim().length in 1..120 && course.none(Char::isISOControl) &&
                    institution.trim().length <= 160 && institution.none(Char::isISOControl)
            "general" ->
                interest.trim().length <= 160 && interest.none(Char::isISOControl)
            else -> false
        }
    }

    fun contactValid(): Boolean =
        Regex("^[6-9][0-9]{9}$").matches(mobile) &&
            contactKind in setOf("guardian", "adult_self") &&
            (category != "school" || contactKind == "guardian") &&
            adultAuthorized

    fun payload(categories: Set<String>, allowedExams: Set<String>): JsonObject? {
        if (!step1Valid(categories, allowedExams) || !contactValid() || !consent) return null
        fun optional(s: String): JsonElement =
            s.trim().takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull

        return buildJsonObject {
            put("p_name", name.trim())
            put("p_category", category)
            put("p_class", if (category == "school") JsonPrimitive(grade) else JsonNull)
            put("p_roll", if (category == "school") optional(roll) else JsonNull)
            put("p_school", if (category == "school") optional(school) else JsonNull)
            put("p_exams", JsonArray(if (category == "competitive") exams.map(::JsonPrimitive) else emptyList()))
            put("p_board", if (category == "school") optional(board) else JsonNull)
            put("p_course", if (category == "higher") optional(course) else JsonNull)
            put("p_institution", if (category == "higher") optional(institution) else JsonNull)
            put("p_interest", if (category == "general") optional(interest) else JsonNull)
            put("p_consent", consent)
            put("p_mobile", "+91$mobile")
            put("p_contact_kind", contactKind)
            put("p_whatsapp_consent", whatsapp)
            put("p_adult_authorized", adultAuthorized)
            put("p_state", state)
            put("p_district", district.trim())
        }
    }
}

internal fun parseExamTargetsFromRows(raw: String): Set<String>? = runCatching {
    if (raw.length > 256000) return null
    val rows = Json.parseToJsonElement(raw).jsonArray
    if (rows.size >= 500) return null
    rows.flatMap { item ->
        val row = item.jsonObject
        val key = row["scope_key"]?.jsonPrimitive?.contentOrNull
        if (row["active"] != JsonPrimitive(true) || key == null ||
            !Regex("^exam:[a-z0-9][a-z0-9-]{0,62}$").matches(key)
        ) {
            emptyList()
        } else {
            legacyExamScopeMapping[key.removePrefix("exam:")] ?: listOf(key)
        }
    }.toSet() + setOf("Other")
}.getOrNull()

/**
 * Canonical Universal Learner Registration client matching src/components/GoogleStudentRegistration.tsx.
 * Uses only existing Supabase endpoints and ksol_register_google_learner_region RPC.
 * Separate memory-only registration identity; never usable for protected student APIs.
 */
internal class GoogleLearnerRegistrationClient(
    private val config: MobileAuthConfig,
    engine: HttpClientEngine? = null
) {
    private val client = if (engine != null) HttpClient(engine) {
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

    private fun HttpRequestBuilder.auth(access: String) {
        header("apikey", config.publishableKey)
        bearerAuth(access)
    }

    private fun current(): String? = token?.takeIf { deadline?.hasPassedNow() == false }

    private suspend fun revoke(access: String) {
        try {
            client.post(config.projectUrl + "/auth/v1/logout") {
                auth(access)
                parameter("scope", "local")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
        }
    }

    suspend fun clear() {
        val old = token
        token = null; userId = null; deadline = null
        allowedCategories = emptySet(); allowedExams = emptySet()
        old?.let { withContext(NonCancellable) { revoke(it) } }
    }

    suspend fun authorizeWithStatus(browser: GoogleBrowserHandoff): GoogleRegistrationAuthResult {
        clear()
        val flow = GooglePkceFlow(config)
        var temporary: String? = null
        var accepted = false
        return try {
            val material = browser.material() ?: return GoogleRegistrationAuthResult.Unavailable
            val url = flow.begin(material.verifier, material.challenge, material.nonce, GoogleAccountTarget.Student)
            val callback = kotlinx.coroutines.withTimeoutOrNull(300000L) { browser.authorize(url) }
                ?: return GoogleRegistrationAuthResult.Cancelled
            val request = flow.accept(callback) ?: return GoogleRegistrationAuthResult.Cancelled
            if (!request.claim()) return GoogleRegistrationAuthResult.Cancelled
            val now = TimeSource.Monotonic.markNow()
            val exchange = client.post(config.projectUrl + "/auth/v1/token") {
                header("apikey", config.publishableKey)
                parameter("grant_type", "pkce")
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("auth_code", request.code)
                    put("code_verifier", request.verifier)
                }.toString())
            }
            if (exchange.status.value == 429) return GoogleRegistrationAuthResult.RateLimited
            if (!exchange.status.isSuccess()) return GoogleRegistrationAuthResult.Unavailable
            val payload = Json.parseToJsonElement(exchange.bodyAsText()).jsonObject
            val access = payload["access_token"]?.jsonPrimitive?.contentOrNull
                ?.takeIf { it.isNotBlank() && it.length <= 16384 }
                ?: return GoogleRegistrationAuthResult.Unavailable
            temporary = access
            val lifetime = payload["expires_in"]?.jsonPrimitive?.longOrNull
                ?.takeIf { it in 1L..86400L }
                ?: return GoogleRegistrationAuthResult.Unavailable
            val expiry = now + lifetime.seconds
            val identity = client.get(config.projectUrl + "/auth/v1/user") { auth(access) }
            if (!identity.status.isSuccess()) return GoogleRegistrationAuthResult.Unavailable
            val user = Json.parseToJsonElement(identity.bodyAsText()).jsonObject
            val id = user["id"]?.jsonPrimitive?.contentOrNull
                ?.takeIf { TeacherAccessContract.uuid.matches(it) }
                ?: return GoogleRegistrationAuthResult.Unavailable
            val verified = (user["identities"] as? JsonArray)?.any { row ->
                val obj = row as? JsonObject ?: return@any false
                val data = obj["identity_data"] as? JsonObject ?: return@any false
                obj["provider"]?.jsonPrimitive?.contentOrNull == "google" &&
                    data["email_verified"]?.jsonPrimitive?.contentOrNull == "true"
            } == true
            if (!verified) return GoogleRegistrationAuthResult.UnverifiedGoogle
            val admin = client.post(config.projectUrl + "/rest/v1/rpc/is_admin") {
                auth(access)
                contentType(ContentType.Application.Json)
                setBody("{}")
            }
            if (!admin.status.isSuccess()) return GoogleRegistrationAuthResult.Unavailable
            if (Json.parseToJsonElement(admin.bodyAsText()) != JsonPrimitive(false)) {
                return GoogleRegistrationAuthResult.AdminOrStaffAccount
            }
            val profiles = client.get(config.projectUrl + "/rest/v1/student_profiles") {
                auth(access)
                parameter("select", "user_id")
                parameter("user_id", "eq.$id")
                parameter("limit", 2)
            }
            if (!profiles.status.isSuccess()) return GoogleRegistrationAuthResult.Unavailable
            if (Json.parseToJsonElement(profiles.bodyAsText()).jsonArray.isNotEmpty()) {
                return GoogleRegistrationAuthResult.DuplicateExistingProfile
            }
            if (expiry.hasPassedNow()) return GoogleRegistrationAuthResult.Unavailable
            token = access; userId = id; deadline = expiry
            accepted = true
            GoogleRegistrationAuthResult.Authorized
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            GoogleRegistrationAuthResult.Unavailable
        } finally {
            flow.cancel()
            if (!accepted) temporary?.let { withContext(NonCancellable) { revoke(it) } }
        }
    }

    suspend fun authorize(browser: GoogleBrowserHandoff): Boolean =
        authorizeWithStatus(browser) == GoogleRegistrationAuthResult.Authorized

    suspend fun categories(): Set<String>? = try {
        val access = current() ?: return null
        val response = client.post(config.projectUrl + "/rest/v1/rpc/ksol_registration_categories") {
            auth(access)
            contentType(ContentType.Application.Json)
            setBody("{}")
        }
        if (!response.status.isSuccess()) null else {
            val rows = Json.parseToJsonElement(response.bodyAsText()).jsonArray
            require(rows.size <= 20)
            rows.mapNotNull { item ->
                val row = item.jsonObject
                row["category"]?.jsonPrimitive?.contentOrNull?.takeIf {
                    it in registrationCategories && row["enabled"] == JsonPrimitive(true)
                }
            }.toSet().also { allowedCategories = it }
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    /** Public active exam target catalogue (teacher_exam_master allows anon SELECT). */
    suspend fun publicExamTargets(): Set<String>? = try {
        val response = client.get(config.projectUrl + "/rest/v1/teacher_exam_master") {
            header("apikey", config.publishableKey)
            parameter("select", "scope_key,active")
            parameter("active", "eq.true")
            parameter("limit", 500)
        }
        if (!response.status.isSuccess()) null else parseExamTargetsFromRows(response.bodyAsText())
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    suspend fun examTargets(): Set<String>? = try {
        val access = current() ?: return null
        val response = client.get(config.projectUrl + "/rest/v1/teacher_exam_master") {
            auth(access)
            parameter("select", "scope_key,active")
            parameter("active", "eq.true")
            parameter("limit", 500)
        }
        if (!response.status.isSuccess()) null else {
            parseExamTargetsFromRows(response.bodyAsText())?.also { allowedExams = it }
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    /** Existing production RPC; never direct insert into profiles or change roles. */
    suspend fun submitWithStatus(draft: LearnerRegistrationDraft): GoogleRegistrationSubmitResult {
        return try {
            val access = current() ?: return GoogleRegistrationSubmitResult.DeniedOrIneligible
            val id = userId ?: return GoogleRegistrationSubmitResult.DeniedOrIneligible
            val body = draft.payload(allowedCategories, allowedExams)
                ?: return GoogleRegistrationSubmitResult.InvalidInput
            val response = client.post(config.projectUrl + "/rest/v1/rpc/ksol_register_google_learner_region") {
                auth(access)
                contentType(ContentType.Application.Json)
                setBody(body.toString())
            }
            if (response.status.value == 429) return GoogleRegistrationSubmitResult.RateLimited
            if (!response.status.isSuccess()) {
                val raw = response.bodyAsText()
                val code = runCatching {
                    Json.parseToJsonElement(raw).jsonObject["code"]?.jsonPrimitive?.contentOrNull
                }.getOrNull()
                return when (code) {
                    "23505" -> GoogleRegistrationSubmitResult.DuplicateAccount
                    "42501" -> GoogleRegistrationSubmitResult.DeniedOrIneligible
                    "22023" -> GoogleRegistrationSubmitResult.InvalidInput
                    else -> GoogleRegistrationSubmitResult.Unavailable
                }
            }
            val profile = client.get(config.projectUrl + "/rest/v1/student_profiles") {
                auth(access)
                parameter("select", "user_id,approval_status,account_status,deleted_at")
                parameter("user_id", "eq.$id")
                parameter("limit", 2)
            }
            if (!profile.status.isSuccess()) return GoogleRegistrationSubmitResult.Unavailable
            val row = Json.parseToJsonElement(profile.bodyAsText()).jsonArray.singleOrNull()?.jsonObject
                ?: return GoogleRegistrationSubmitResult.Unavailable
            if (row["user_id"] == JsonPrimitive(id) &&
                row["deleted_at"] == JsonNull &&
                StudentLoginContract.isActive(
                    row["approval_status"]?.jsonPrimitive?.contentOrNull,
                    row["account_status"]?.jsonPrimitive?.contentOrNull,
                    null
                )
            ) {
                GoogleRegistrationSubmitResult.Confirmed
            } else {
                GoogleRegistrationSubmitResult.DeniedOrIneligible
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            GoogleRegistrationSubmitResult.Unavailable
        }
    }

    suspend fun submit(draft: LearnerRegistrationDraft): Boolean =
        submitWithStatus(draft) == GoogleRegistrationSubmitResult.Confirmed

    fun close() {
        token = null; userId = null; deadline = null
        client.close()
    }
}
