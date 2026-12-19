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

internal sealed interface GoogleExchangeResult {
    data object Denied : GoogleExchangeResult
    data object Unavailable : GoogleExchangeResult
    class Student(val session: VerifiedStudentSession) : GoogleExchangeResult
    class Teacher(val profile: ApprovedTeacher, val session: VerifiedGoogleSession) : GoogleExchangeResult
}
internal class VerifiedGoogleSession(val userId: String, internal val token: String,
    private val deadline: kotlin.time.TimeMark) {
    fun isExpired() = deadline.hasPassedNow()
    override fun toString() = "VerifiedGoogleSession(redacted)"
}

/** Review-only: called only with a validated PKCE callback. No platform binding or persistence. */
internal class GoogleCodeExchangeClient(private val config: MobileAuthConfig, engine: HttpClientEngine? = null) {
    private val client = if (engine == null) HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } else HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    suspend fun exchange(request: GooglePkceFlow.Exchange): GoogleExchangeResult {
        if (!request.claim()) return GoogleExchangeResult.Denied
        var token: String? = null
        var accepted = false
        return try {
            val requestedAt = TimeSource.Monotonic.markNow()
            val response = client.post(config.projectUrl + "/auth/v1/token") {
                parameter("grant_type", "pkce")
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("auth_code", request.code)
                    put("code_verifier", request.verifier)
                }.toString())
            }
            if (response.status.value in listOf(400, 401, 403)) return GoogleExchangeResult.Denied
            if (!response.status.isSuccess()) return GoogleExchangeResult.Unavailable
            val payload = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            val access = payload["access_token"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
                ?: return GoogleExchangeResult.Unavailable
            token = access
            val lifetime = payload["expires_in"]?.jsonPrimitive?.longOrNull?.takeIf { it in 1L..86400L }
                ?: return GoogleExchangeResult.Denied
            val deadline = requestedAt + lifetime.seconds
            val user = client.get(config.projectUrl + "/auth/v1/user") {
                header("apikey", config.publishableKey)
                bearerAuth(access)
            }
            if (user.status.value in listOf(401, 403)) return GoogleExchangeResult.Denied
            if (!user.status.isSuccess()) return GoogleExchangeResult.Unavailable
            val identity = Json.parseToJsonElement(user.bodyAsText()).jsonObject
            val id = identity["id"]?.jsonPrimitive?.contentOrNull?.takeIf { TeacherAccessContract.uuid.matches(it) }
                ?: return GoogleExchangeResult.Denied
            val googleVerified = (identity["identities"] as? JsonArray)?.any { entry ->
                val item = entry as? JsonObject ?: return@any false
                val data = item["identity_data"] as? JsonObject ?: return@any false
                item["provider"]?.jsonPrimitive?.contentOrNull == "google" &&
                    data["email_verified"]?.jsonPrimitive?.contentOrNull == "true"
            } == true
            if (!googleVerified) return GoogleExchangeResult.Denied
            val result = when (request.target) {
                GoogleAccountTarget.Student -> {
                    val profile = client.get(config.projectUrl + "/rest/v1/student_profiles") {
                        parameter("select", "user_id,approval_status,account_status,deleted_at")
                        parameter("user_id", "eq.$id")
                        parameter("limit", "2")
                        header("apikey", config.publishableKey)
                        bearerAuth(access)
                    }
                    if (!profile.status.isSuccess()) return GoogleExchangeResult.Unavailable
                    val row = Json.parseToJsonElement(profile.bodyAsText()).jsonArray.singleOrNull()?.jsonObject
                        ?: return GoogleExchangeResult.Denied
                    if (row["user_id"]?.jsonPrimitive?.contentOrNull != id || row["deleted_at"] != JsonNull ||
                        !StudentLoginContract.isActive(row["approval_status"]?.jsonPrimitive?.contentOrNull,
                            row["account_status"]?.jsonPrimitive?.contentOrNull, null)) return GoogleExchangeResult.Denied
                    GoogleExchangeResult.Student(VerifiedStudentSession(id, access, deadline, studentRefreshCredential(config, id, payload)))
                }
                GoogleAccountTarget.Teacher -> {
                    val profile = client.post(config.projectUrl + "/rest/v1/rpc/teacher_v2_snapshot") {
                        header("apikey", config.publishableKey)
                        bearerAuth(access)
                        contentType(ContentType.Application.Json)
                        setBody(buildJsonObject { put("p_user_id", id) }.toString())
                    }
                    if (!profile.status.isSuccess()) return GoogleExchangeResult.Unavailable
                    val approved = TeacherAccessContract.approved(Json.parseToJsonElement(profile.bodyAsText()), id)
                        ?: return GoogleExchangeResult.Denied
                    GoogleExchangeResult.Teacher(approved, VerifiedGoogleSession(id, access, deadline))
                }
            }
            if (deadline.hasPassedNow()) return GoogleExchangeResult.Denied
            accepted = true
            result
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { GoogleExchangeResult.Unavailable }
        finally { if (!accepted) token?.let { withContext(NonCancellable) { revoke(it) } } }
    }

    suspend fun revoke(token: String): Boolean = try {
        client.post(config.projectUrl + "/auth/v1/logout") {
            parameter("scope", "local")
            header("apikey", config.publishableKey)
            bearerAuth(token)
        }.status.isSuccess()
    } catch (e: CancellationException) { throw e }
      catch (_: Exception) { false }
    fun close() = client.close()
}
