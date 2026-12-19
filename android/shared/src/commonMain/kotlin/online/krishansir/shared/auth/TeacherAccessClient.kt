package online.krishansir.shared.auth

import io.ktor.client.call.body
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

internal data class TeacherWorkCounts(val drafts: Long, val pending: Long, val approved: Long, val rejected: Long)
internal data class TeacherWorkProgress(val materials: TeacherWorkCounts?, val assessments: TeacherWorkCounts?)

/** Review-only authorization adapter, not an OAuth implementation.
 * Derives identity from authenticated /user rather than caller-supplied role or ID.
 */
internal class TeacherAccessClient(private val config: MobileAuthConfig, engine: HttpClientEngine) {
    private val client = HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    suspend fun verify(accessToken: String, expectedUserId: String? = null): TeacherAccessResult {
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
            if (expectedUserId != null && id != expectedUserId) return TeacherAccessResult.Denied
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
    /** Read counts only, never draft content, review notes, answer keys or other teachers' data.
     * Existing RLS remains authoritative; the native teacher runtime stays release-gated.
     */
    suspend fun workProgress(session: VerifiedGoogleSession): TeacherWorkProgress? {
        if (session.isExpired() || !TeacherAccessContract.uuid.matches(session.userId)) return null
        return try {
            val before = (verify(session.token, session.userId) as? TeacherAccessResult.Approved)?.profile ?: return null
            val response = client.post(config.projectUrl + "/rest/v1/rpc/teacher_v2_beta_capabilities") {
                header("apikey", config.publishableKey)
                bearerAuth(session.token)
                contentType(ContentType.Application.Json)
                setBody("{}")
            }
            if (!response.status.isSuccess()) return null
            val caps = Json.parseToJsonElement(response.bodyAsText()) as? JsonObject ?: return null
            if (caps["registration"] != JsonPrimitive(true) || caps["advanced"] != JsonPrimitive(true)) return null
            val materials = caps["materials"] == JsonPrimitive(true) && before.scopes.any { it.workType == "materials.draft" }
            val assessments = before.scopes.any { it.workType == "assessment.draft" }
            suspend fun count(table: String, status: String? = null): Long {
                check(!session.isExpired())
                val result = client.head(config.projectUrl + "/rest/v1/" + table) {
                    parameter("select", "id")
                    parameter("author_id", "eq." + session.userId)
                    parameter("limit", "1")
                    if (status != null) parameter("status", "eq." + status)
                    header("apikey", config.publishableKey)
                    bearerAuth(session.token)
                    header("Prefer", "count=exact")
                }
                check(result.status.isSuccess())
                val range = result.headers["Content-Range"] ?: error("Missing exact count")
                return range.substringAfterLast('/').toLongOrNull()?.takeIf { it >= 0 }
                    ?: error("Invalid exact count")
            }
            suspend fun collect(prefix: String) = TeacherWorkCounts(
                count(prefix + "_drafts"),
                count(prefix + "_reviews", "pending"),
                count(prefix + "_reviews", "approved"),
                count(prefix + "_reviews", "rejected")
            )
            val result = TeacherWorkProgress(
                if (materials) collect("teacher_v2_material") else null,
                if (assessments) collect("teacher_v2_assessment") else null
            )
            val after = (verify(session.token, session.userId) as? TeacherAccessResult.Approved)?.profile
            if (session.isExpired() || after == null || before.employeeId != after.employeeId ||
                before.scopes.toSet() != after.scopes.toSet()) null else result
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { null }
    }

    /** Owner-only private photo. No signed or public URL and no arbitrary storage path. */
    suspend fun ownPhoto(session: VerifiedGoogleSession): ByteArray? {
        if(session.isExpired() || !TeacherAccessContract.uuid.matches(session.userId)) return null
        return try {
            if(verify(session.token, session.userId) !is TeacherAccessResult.Approved) return null
            val caps=client.post(config.projectUrl+"/rest/v1/rpc/teacher_v2_beta_capabilities") {
                header("apikey",config.publishableKey)
                bearerAuth(session.token)
                contentType(ContentType.Application.Json)
                setBody("{}")
            }
            if(!caps.status.isSuccess() || Json.parseToJsonElement(caps.bodyAsText()).jsonObject["photos"]!=JsonPrimitive(true)) return null
            if(session.isExpired()) return null
            val response=client.get(config.projectUrl+"/storage/v1/object/authenticated/teacher-profile-photos-private/"+session.userId.lowercase()+"/profile.webp") {
                header("apikey",config.publishableKey)
                bearerAuth(session.token)
            }
            if(!response.status.isSuccess() || (response.headers[HttpHeaders.ContentLength]?.toLongOrNull() ?: 0)>TeacherPhotoPolicy.MAX_BYTES) return null
            if(response.headers[HttpHeaders.ContentType]?.substringBefore(';') !in setOf("image/webp","application/octet-stream")) return null
            val bytes=response.body<ByteArray>()
            if(session.isExpired() || !TeacherPhotoPolicy.accepts(bytes)) { bytes.fill(0); null } else bytes
        } catch(e: CancellationException) { throw e }
          catch(_: Exception) { null }
    }
    fun close() = client.close()
}
