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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.json.*
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds

/** Explicit test/environment configuration; never accepts service-role or secret keys. */
internal class MobileAuthConfig(val projectUrl: String, val publishableKey: String) {
    init {
        require(Regex("^https://[a-z0-9]+\\.supabase\\.co$").matches(projectUrl))
        require(Regex("^sb_publishable_[A-Za-z0-9_-]+$").matches(publishableKey))
    }
    override fun toString(): String = "MobileAuthConfig(redacted)"
}

internal class VerifiedStudentSession(
    val userId: String,
    accessToken: String,
    deadline: TimeMark,
    refreshCredential: StudentRefreshCredential? = null
) {
    // One identity-stable handle keeps an open exam and its server deadline intact.
    private class Tokens(val access: String, val deadline: TimeMark, val refresh: StudentRefreshCredential?)
    private val tokens = MutableStateFlow(Tokens(accessToken, deadline, refreshCredential))
    private val invalidated = MutableStateFlow(false)
    internal val accessToken get() = tokens.value.access
    internal val refreshCredential get() = tokens.value.refresh
    fun isExpired(): Boolean = invalidated.value || tokens.value.deadline.hasPassedNow()
    internal fun renewalDue() = !isExpired() && tokens.value.deadline.elapsedNow() >= (-150).seconds
    internal fun adoptVerifiedTokens(next: VerifiedStudentSession) {
        check(!invalidated.value && next.userId == userId && !next.isExpired())
        check(next.refreshCredential?.userId == userId)
        tokens.value = next.tokens.value
    }
    internal fun invalidate() { invalidated.value = true }
    override fun toString(): String = "VerifiedStudentSession(redacted)"
}

/** Opaque, environment-bound refresh material; never log or persist a password. */
internal class StudentRefreshCredential(val projectUrl: String, val userId: String, internal val token: String) {
    override fun toString() = "StudentRefreshCredential(redacted)"
}

internal fun studentRefreshCredential(config: MobileAuthConfig, id: String, payload: JsonObject): StudentRefreshCredential? {
    val refresh = (payload["refresh_token"] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
        ?.takeIf { it.isNotBlank() && it.length <= 16384 && it.none { c -> c.isWhitespace() || c.isISOControl() } }
        ?: return null
    return StudentRefreshCredential(config.projectUrl, id, refresh)
}

internal sealed interface StudentSignInResult {
    data object InvalidInput : StudentSignInResult
    data object Rejected : StudentSignInResult
    data object Unavailable : StudentSignInResult
    class Verified(val session: VerifiedStudentSession) : StudentSignInResult
}

internal enum class StudentRevalidation { Verified, Denied, Unavailable }

/** No storage, no refresh-token persistence, no UI or production endpoint binding. */
internal class StudentAuthClient(
    private val config: MobileAuthConfig,
    engine: HttpClientEngine? = null
) {
    private val client = if (engine != null) HttpClient(engine) {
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

    suspend fun signIn(identifier: String, password: String): StudentSignInResult {
        val email = try { StudentLoginContract.emailFor(identifier) }
        catch (_: IllegalArgumentException) { return StudentSignInResult.InvalidInput }
        if (password.isEmpty() || password.length > 4096) return StudentSignInResult.InvalidInput
        var token: String? = null
        var accepted = false
        return try {
            val requestedAt = TimeSource.Monotonic.markNow()
            val auth = client.post(config.projectUrl + "/auth/v1/token") {
                parameter("grant_type", "password")
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("email", email)
                    put("password", password)
                }.toString())
            }
            if (auth.status.value in 400..499) {
                return if (auth.status.value == 429) StudentSignInResult.Unavailable else StudentSignInResult.Rejected
            }
            if (!auth.status.isSuccess()) return StudentSignInResult.Unavailable
            val body = Json.parseToJsonElement(auth.bodyAsText()).jsonObject
            val accessToken = body["access_token"]?.jsonPrimitive?.contentOrNull
                ?.takeIf { it.isNotBlank() } ?: return StudentSignInResult.Unavailable
            token = accessToken
            val expiresIn = body["expires_in"]?.jsonPrimitive?.longOrNull
                ?.takeIf { it in 1L..86400L } ?: return StudentSignInResult.Rejected
            val deadline = requestedAt + expiresIn.seconds
            val id = body["user"]?.jsonObject?.get("id")?.jsonPrimitive?.contentOrNull
                ?: return StudentSignInResult.Rejected
            if (!Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$").matches(id))
                return StudentSignInResult.Rejected
            val profile = client.get(config.projectUrl + "/rest/v1/student_profiles") {
                parameter("select", "user_id,approval_status,account_status,deleted_at")
                parameter("user_id", "eq.$id")
                parameter("limit", "2")
                header("apikey", config.publishableKey)
                bearerAuth(accessToken)
            }
            if (!profile.status.isSuccess()) return StudentSignInResult.Unavailable
            val row = Json.parseToJsonElement(profile.bodyAsText()).jsonArray.singleOrNull()?.jsonObject
                ?: return StudentSignInResult.Rejected
            val owner = row["user_id"]?.jsonPrimitive?.contentOrNull
            val approval = row["approval_status"]?.jsonPrimitive?.contentOrNull
            val status = row["account_status"]?.jsonPrimitive?.contentOrNull
            if (owner != id || row["deleted_at"] != JsonNull ||
                !StudentLoginContract.isActive(approval, status, null)) return StudentSignInResult.Rejected
            if (deadline.hasPassedNow()) return StudentSignInResult.Rejected
            accepted = true
            StudentSignInResult.Verified(VerifiedStudentSession(id, accessToken, deadline, studentRefreshCredential(config, id, body)))
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            StudentSignInResult.Unavailable
        } finally {
            if (!accepted) token?.let { withContext(NonCancellable) { revoke(it) } }
        }
    }

    /** Exchange a stored refresh credential for a fresh session. Never trust a persisted deadline.
     * Caller must serialize restoration and replace rotated material atomically before enabling persistence.
     */
    suspend fun restore(credential: StudentRefreshCredential): StudentSignInResult {
        if (credential.projectUrl != config.projectUrl ||
            !TeacherAccessContract.uuid.matches(credential.userId) ||
            credential.token.isBlank() || credential.token.length > 16384 ||
            credential.token.any { it.isWhitespace() || it.isISOControl() }) return StudentSignInResult.Rejected
        var issued: String? = null
        var accepted = false
        return try {
            val requestedAt = TimeSource.Monotonic.markNow()
            val response = client.post(config.projectUrl + "/auth/v1/token") {
                parameter("grant_type", "refresh_token")
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("refresh_token", credential.token) }.toString())
            }
            if (response.status.value in listOf(400, 401, 403)) return StudentSignInResult.Rejected
            if (!response.status.isSuccess()) return StudentSignInResult.Unavailable
            val payload = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            val access = payload["access_token"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: return StudentSignInResult.Rejected
            issued = access
            val lifetime = payload["expires_in"]?.jsonPrimitive?.longOrNull?.takeIf { it in 1L..86400L }
                ?: return StudentSignInResult.Rejected
            val deadline = requestedAt + lifetime.seconds
            val id = payload["user"]?.jsonObject?.get("id")?.jsonPrimitive?.contentOrNull
            if (id != credential.userId) return StudentSignInResult.Rejected
            val rotated = studentRefreshCredential(config, credential.userId, payload)
                ?: return StudentSignInResult.Rejected
            val session = VerifiedStudentSession(credential.userId, access, deadline, rotated)
            when (revalidateStatus(session)) {
                StudentRevalidation.Verified -> Unit
                StudentRevalidation.Denied -> {
                    session.invalidate()
                    return StudentSignInResult.Rejected
                }
                StudentRevalidation.Unavailable -> {
                    session.invalidate()
                    return StudentSignInResult.Unavailable
                }
            }
            accepted = true
            StudentSignInResult.Verified(session)
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { StudentSignInResult.Unavailable }
        finally { if (!accepted) issued?.let { withContext(NonCancellable) { revoke(it) } } }
    }

    /** Distinguish a definitive denial from a temporary inability to verify. */
    suspend fun revalidate(session: VerifiedStudentSession): Boolean =
        revalidateStatus(session) == StudentRevalidation.Verified

    suspend fun revalidateStatus(session: VerifiedStudentSession): StudentRevalidation {
        if(session.isExpired()) return StudentRevalidation.Denied
        fun failure(status: HttpStatusCode): StudentRevalidation =
            if(status.value in setOf(400,401,403,404)) StudentRevalidation.Denied else StudentRevalidation.Unavailable
        return try {
            val identity = client.get(config.projectUrl + "/auth/v1/user") {
                header("apikey", config.publishableKey)
                bearerAuth(session.accessToken)
            }
            if (!identity.status.isSuccess()) return failure(identity.status)
            if (Json.parseToJsonElement(identity.bodyAsText()).jsonObject["id"]?.jsonPrimitive?.contentOrNull != session.userId)
                return StudentRevalidation.Denied
            val profile = client.get(config.projectUrl + "/rest/v1/student_profiles") {
                parameter("select", "user_id,approval_status,account_status,deleted_at")
                parameter("user_id", "eq."+session.userId)
                parameter("limit", "2")
                header("apikey", config.publishableKey)
                bearerAuth(session.accessToken)
            }
            if (!profile.status.isSuccess()) return failure(profile.status)
            val row = Json.parseToJsonElement(profile.bodyAsText()).jsonArray.singleOrNull()?.jsonObject ?: return StudentRevalidation.Denied
            if(row["user_id"]?.jsonPrimitive?.contentOrNull == session.userId &&
                row["deleted_at"] == JsonNull &&
                StudentLoginContract.isActive(row["approval_status"]?.jsonPrimitive?.contentOrNull,
                    row["account_status"]?.jsonPrimitive?.contentOrNull, null) &&
                !session.isExpired()) StudentRevalidation.Verified else StudentRevalidation.Denied
        } catch(e:CancellationException){throw e}
          catch(_:Exception){StudentRevalidation.Unavailable}
    }

    suspend fun signOut(session: VerifiedStudentSession): Boolean = revoke(session.accessToken)

    private suspend fun revoke(token: String): Boolean = try {
        client.post(config.projectUrl + "/auth/v1/logout") {
            parameter("scope", "local")
            header("apikey", config.publishableKey)
            bearerAuth(token)
        }.status.isSuccess()
    } catch (e: CancellationException) { throw e }
      catch (_: Exception) { false }

    fun close() = client.close()
}
