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

internal val studentAreaTypes = listOf("village", "city", "town", "other")
internal const val DEFAULT_KSOL_SCHOOL = "Govt Girls High School, Dhanger"

/** Canonical student registration draft matching website AuthContext.tsx and handle_new_student_profile(). */
internal data class NativeStudentRegistrationDraft(
    val studentName: String,
    val studentClass: String,
    val rollNo: String,
    val schoolName: String,
    val country: String = "India",
    val state: String = "Haryana",
    val district: String,
    val areaType: String = "village",
    val localityName: String,
    val pinCode: String = "",
    val identifier: String,
    val password: String,
    val confirmPassword: String,
    val acceptedTerms: Boolean
) {
    fun step1Valid(): Boolean =
        studentName.trim().length in 1..120 &&
            studentClass in (6..12).map(Int::toString) &&
            rollNo.trim().length in 1..40 &&
            schoolName.trim().length in 1..160 &&
            listOf(studentName, rollNo, schoolName).none { value -> value.any(Char::isISOControl) }

    fun step2Valid(): Boolean =
        country.trim().length in 1..80 &&
            state in registrationStates &&
            district.trim().length in 1..80 &&
            district.none { it.isDigit() || it in "@/\\" || it.isISOControl() } &&
            areaType in studentAreaTypes &&
            localityName.trim().length in 1..160 &&
            (pinCode.isEmpty() || Regex("^[0-9]{6}$").matches(pinCode)) &&
            listOf(country, district, localityName).none { value -> value.any(Char::isISOControl) }

    fun identifierValid(): Boolean =
        identifier.isNotBlank() && runCatching {
            val resolved = StudentLoginContract.emailFor(identifier)
            if ('@' in identifier.trim()) StudentLoginContract.isValidEmail(resolved) else true
        }.getOrDefault(false)

    fun step3Valid(): Boolean =
        identifierValid() &&
            StudentPasswordPolicy.isAcceptable(password) &&
            password == confirmPassword &&
            acceptedTerms

    fun isValid(): Boolean = step1Valid() && step2Valid() && step3Valid()

    fun resolvedEmail(): String {
        val input = identifier.trim()
        return if ('@' in input) {
            val lowered = input.lowercase()
            require(StudentLoginContract.isValidEmail(lowered)) { "Enter a valid email address." }
            lowered
        } else {
            StudentLoginContract.emailFor(input)
        }
    }

    fun buildSignUpBody(): JsonObject {
        val input = identifier.trim()
        val isEmail = '@' in input
        val mobile = if (isEmail) null else StudentLoginContract.normalizeIndianMobileOrNull(input)
            ?: throw IllegalArgumentException("Invalid Indian mobile number.")
        val email = resolvedEmail()
        return buildJsonObject {
            put("email", email)
            put("password", password)
            put("data", buildJsonObject {
                put("full_name", studentName.trim())
                put("student_class", studentClass)
                put("roll_no", rollNo.trim())
                put("school_name", schoolName.trim())
                put("country", country.trim())
                put("state", state.trim())
                put("district", district.trim())
                put("area_type", areaType)
                put("locality_name", localityName.trim())
                put("pin_code", pinCode.trim())
                put("account_type", "student")
                put("login_method", if (isEmail) "email" else "mobile")
                put("mobile_number", mobile?.let(::JsonPrimitive) ?: JsonNull)
            })
        }
    }
}

internal enum class NativeRegistrationResult {
    SubmittedPendingApproval,
    DuplicateAccount,
    InvalidInput,
    RateLimited,
    DisabledOrPolicyBlocked,
    Unavailable
}

/**
 * Registers a student via the existing Supabase Auth signup endpoint and
 * canonical handle_new_student_profile() trigger.
 * Always revokes any returned session immediately so pending accounts never stay signed in.
 * Publishable key only; never stores or logs passwords.
 */
internal class NativeStudentRegistrationClient(
    private val config: MobileAuthConfig,
    engine: HttpClientEngine? = null
) {
    private val http = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) {
            requestTimeoutMillis = 15000
            connectTimeoutMillis = 10000
            socketTimeoutMillis = 15000
        }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) {
            requestTimeoutMillis = 15000
            connectTimeoutMillis = 10000
            socketTimeoutMillis = 15000
        }
    }

    suspend fun register(draft: NativeStudentRegistrationDraft): NativeRegistrationResult {
        if (!draft.isValid()) return NativeRegistrationResult.InvalidInput
        val body = try {
            draft.buildSignUpBody().toString()
        } catch (_: IllegalArgumentException) {
            return NativeRegistrationResult.InvalidInput
        }
        var issuedToken: String? = null
        return try {
            val response = http.post(config.projectUrl + "/auth/v1/signup") {
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(body)
            }
            val raw = response.bodyAsText()
            if (raw.length > 65536) return NativeRegistrationResult.Unavailable
            val parsed = runCatching { Json.parseToJsonElement(raw).jsonObject }.getOrNull()
            if (response.status.value == 429) return NativeRegistrationResult.RateLimited
            if (!response.status.isSuccess()) {
                val errorCode = (parsed?.get("error_code") ?: parsed?.get("code"))
                    ?.jsonPrimitive?.contentOrNull?.lowercase().orEmpty()
                val message = (parsed?.get("msg") ?: parsed?.get("message") ?: parsed?.get("error_description"))
                    ?.jsonPrimitive?.contentOrNull?.lowercase().orEmpty()
                return when {
                    errorCode in setOf("user_already_exists", "email_exists", "phone_exists") ||
                        "already registered" in message || "already exists" in message ->
                        NativeRegistrationResult.DuplicateAccount
                    errorCode in setOf("signup_disabled", "email_provider_disabled") ||
                        "signups not allowed" in message ->
                        NativeRegistrationResult.DisabledOrPolicyBlocked
                    errorCode in setOf("weak_password", "validation_failed", "invalid_email") ||
                        "password" in message && ("weak" in message || "short" in message || "characters" in message) ->
                        NativeRegistrationResult.InvalidInput
                    response.status.value in 400..499 -> NativeRegistrationResult.InvalidInput
                    else -> NativeRegistrationResult.Unavailable
                }
            }
            val payload = parsed ?: return NativeRegistrationResult.Unavailable
            issuedToken = (payload["access_token"] ?: (payload["session"] as? JsonObject)?.get("access_token"))
                ?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() && it.length <= 16384 }
            val userObj = (payload["user"] as? JsonObject) ?: payload
            // Supabase returns a user object with an empty identities array when duplicate email signup is obfuscated.
            val identities = userObj["identities"] as? JsonArray
            if (identities != null && identities.isEmpty()) {
                return NativeRegistrationResult.DuplicateAccount
            }
            val userId = userObj["id"]?.jsonPrimitive?.contentOrNull
            if (userId == null || !TeacherAccessContract.uuid.matches(userId)) {
                return NativeRegistrationResult.Unavailable
            }
            NativeRegistrationResult.SubmittedPendingApproval
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            NativeRegistrationResult.Unavailable
        } finally {
            issuedToken?.let { token ->
                withContext(NonCancellable) { revokeLocal(token) }
            }
        }
    }

    private suspend fun revokeLocal(accessToken: String) {
        try {
            http.post(config.projectUrl + "/auth/v1/logout") {
                parameter("scope", "local")
                header("apikey", config.publishableKey)
                bearerAuth(accessToken)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Best-effort local revocation; pending account is blocked by RLS regardless.
        }
    }

    fun close() = http.close()
}
