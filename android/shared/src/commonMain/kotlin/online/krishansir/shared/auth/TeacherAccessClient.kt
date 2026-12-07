package online.krishansir.shared.auth

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*

internal sealed interface TeacherAccessResult {
    data object Denied : TeacherAccessResult
    data object Unavailable : TeacherAccessResult
    class Approved(val profile: ApprovedTeacher) : TeacherAccessResult
}

/** Review-only authorization adapter, not an OAuth implementation.
 * Derives identity from authenticated /user rather than caller-supplied role or ID.
 */
internal class TeacherAccessClient(private val config: MobileAuthConfig, engine: HttpClientEngine) {
    private val client = HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    suspend fun verify(accessToken: String): TeacherAccessResult {
        if (accessToken.isBlank()) return TeacherAccessResult.Denied
        return try {
            val user = client.get(config.projectUrl + "/auth/v1/user") {
                header("apikey", config.publishableKey)
                bearerAuth(accessToken)
            }
            if (user.status.value in listOf(401, 403)) return TeacherAccessResult.Denied
            if (!user.status.isSuccess()) return TeacherAccessResult.Unavailable
            val id = Json.parseToJsonElement(user.bodyAsText()).jsonObject["id"]?.jsonPrimitive?.contentOrNull
                ?.takeIf { TeacherAccessContract.uuid.matches(it) } ?: return TeacherAccessResult.Denied
            val response = client.post(config.projectUrl + "/rest/v1/rpc/teacher_v2_snapshot") {
                header("apikey", config.publishableKey)
                bearerAuth(accessToken)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("p_user_id", id) }.toString())
            }
            if (response.status.value in listOf(401, 403)) return TeacherAccessResult.Denied
            if (!response.status.isSuccess()) return TeacherAccessResult.Unavailable
            val profile = TeacherAccessContract.approved(Json.parseToJsonElement(response.bodyAsText()), id)
                ?: return TeacherAccessResult.Denied
            TeacherAccessResult.Approved(profile)
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { TeacherAccessResult.Unavailable }
    }
    fun close() = client.close()
}
