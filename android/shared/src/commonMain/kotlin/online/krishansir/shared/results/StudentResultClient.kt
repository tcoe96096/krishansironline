package online.krishansir.shared.results

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.HttpResponse
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import online.krishansir.shared.auth.TeacherAccessContract

internal data class ResultAttempt(val id: String, val testId: String, val status: String,
    val startedAt: String, val score: Double?, val total: Double?,
    val category: String? = null, val title: String? = null,
    val audience: String? = null, val subject: String? = null, val titleHi: String? = null)
internal sealed interface ResultResponse<out T> {
    data class Ok<T>(val value: T) : ResultResponse<T>
    data object Unavailable : ResultResponse<Nothing>
}

/** Read-only student result adapter. No release, approval, generation or storage access. */
internal class StudentResultClient(private val config: MobileAuthConfig, engine: HttpClientEngine?,
    private val session: VerifiedStudentSession) {
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 20000; connectTimeoutMillis = 10000 }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 20000; connectTimeoutMillis = 10000 }
    }
    private suspend fun boundedText(response: HttpResponse, limit: Long): String {
        val bytes = response.bodyAsChannel().readRemaining(limit + 1L).readByteArray()
        check(bytes.size <= limit)
        return bytes.decodeToString(throwOnInvalidSequence = true)
    }
    private fun HttpRequestBuilder.auth() {
        check(!session.isExpired())
        header("apikey",config.publishableKey)
        bearerAuth(session.accessToken)
    }
    private suspend fun <T> guarded(block: suspend () -> T): ResultResponse<T> = try {
        check(!session.isExpired())
        val value = block()
        check(!session.isExpired())
        ResultResponse.Ok(value)
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { ResultResponse.Unavailable }

    suspend fun history(offset: Int = 0, includeTestDetails: Boolean = true): ResultResponse<List<ResultAttempt>> = guarded {
        check(offset in 0..100000)
        val response = client.get(config.projectUrl + "/rest/v1/test_attempts") {
            auth()
            val fields = "id,student_id,test_id,status,started_at,score,total_marks"
            parameter("select", if (includeTestDetails)
                fields + ",tests!test_attempts_test_id_fkey(audience_type,class_level,target_exam,title,subject)"
            else fields)
            parameter("student_id","eq."+session.userId)
            parameter("order","started_at.desc,id.asc")
            parameter("limit",50)
            parameter("offset",offset)
        }
        check(response.status.isSuccess())
        val raw = boundedText(response, 512000L)
        val rows = Json.parseToJsonElement(raw).jsonArray
        check(rows.size <= 50)
        val list = rows.map { element ->
            val row = element.jsonObject
            fun text(key: String) = row[key]?.jsonPrimitive?.takeIf { it.isString }?.contentOrNull
                ?: error("Invalid row")
            val id = text("id")
            check(TeacherAccessContract.uuid.matches(id) && text("student_id") == session.userId)
            val status = text("status")
            check(status in setOf("in_progress","submitted","expired"))
            val score = row["score"]?.jsonPrimitive?.doubleOrNull
            val total = row["total_marks"]?.jsonPrimitive?.doubleOrNull
            val validScore = status == "submitted" && score != null && total != null &&
                score.isFinite() && total.isFinite() && total > 0 && score in 0.0..total
            // Published test metadata is optional; the owned score remains authoritative.
            val test = row["tests"] as? JsonObject
            fun metadata(key: String) = (test?.get(key) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.trim()?.takeIf { it.isNotBlank() && it.length <= 200 }
            val category = when(metadata("audience_type")) {
                "school" -> metadata("class_level")?.let { "Class " + it }
                "competitive" -> metadata("target_exam")
                else -> null
            }
            val names = test?.get("title") as? JsonObject
            fun name(lang: String) = (names?.get(lang) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.trim()?.takeIf { it.isNotBlank() && it.length <= 1000 }
            val title = name("en") ?: name("hi")
            ResultAttempt(id,text("test_id"),status,text("started_at"),
                if(validScore) score else null,if(validScore) total else null,category,title,
                metadata("audience_type")?.takeIf { it in setOf("school","competitive") },metadata("subject"),name("hi"))
        }
        check(list.map { it.id }.distinct().size == list.size)
        list
    }

    suspend fun review(id: String, language: String): ResultResponse<TestReview?> = guarded {
        check(TeacherAccessContract.uuid.matches(id))
        val bytes = client.preparePost(config.projectUrl + "/rest/v1/rpc/ksol_my_complete_test_review") {
            auth()
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject { put("p_attempt_id", id) }.toString())
        }.execute { response ->
            check(response.status.isSuccess() || response.status.value in 400..499)
            val limit = if (response.status.isSuccess()) 8388608L else 4096L
            val data = response.bodyAsChannel().readRemaining(limit + 1).readByteArray()
            check(data.size <= limit)
            if (response.status.isSuccess()) data else {
                check(Json.parseToJsonElement(data.decodeToString()).jsonObject["code"]?.jsonPrimitive?.contentOrNull == "55000")
                null
            }
        }
        if (bytes == null) null else try {
            parseTestReview(bytes.decodeToString(throwOnInvalidSequence = true), session.userId, id, language)
        } finally { bytes.fill(0) }
    }

    private class TemporaryReleaseFailure : Exception()

    private suspend fun version(attemptId: String): Int? {
        check(TeacherAccessContract.uuid.matches(attemptId))
        val raw = try {
            val response = client.post(config.projectUrl + "/rest/v1/rpc/ksol_my_released_result_version") {
                auth()
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject { put("p_attempt_id",attemptId) }.toString())
            }
            if (response.status.value in setOf(408, 500, 502, 503, 504)) throw TemporaryReleaseFailure()
            check(response.status.isSuccess())
            boundedText(response, 4096L)
        } catch (e: kotlinx.io.IOException) {
            throw TemporaryReleaseFailure()
        }
        val value = Json.parseToJsonElement(raw)
        if(value == JsonNull) return null
        return value.jsonPrimitive.takeUnless { it.isString }?.intOrNull?.takeIf { it > 0 }
            ?: error("Invalid version")
    }

    suspend fun releasedVersion(attemptId: String): ResultResponse<Int?> = guarded { version(attemptId) }

    /** Only the open scorecard may poll. Export and preview authorization remain single checks. */
    suspend fun awaitRelease(attemptId: String, waiting: (Int, Boolean) -> Unit): ResultResponse<Int?> {
        for (number in 1..5) {
            if (session.isExpired()) return ResultResponse.Unavailable
            val release = try {
                val current = version(attemptId)
                if (session.isExpired()) return ResultResponse.Unavailable
                ResultResponse.Ok(current)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: TemporaryReleaseFailure) {
                ResultResponse.Unavailable
            } catch (_: Exception) {
                return ResultResponse.Unavailable
            }
            if (number == 5 || (release is ResultResponse.Ok && release.value != null)) return release
            waiting(number, release === ResultResponse.Unavailable)
            kotlinx.coroutines.delay(15000L)
        }
        return ResultResponse.Unavailable
    }

    /** Fresh release check, then authorized Edge Function. Bytes stay in memory. */
    suspend fun pdf(attemptId: String, expectedVersion: Int? = null): ResultResponse<ByteArray> = guarded {
        val current = checkNotNull(version(attemptId))
        check(expectedVersion == null || expectedVersion == current)
        val bytes = client.preparePost(config.projectUrl + "/functions/v1/ksol-result-pdf-download") {
            auth()
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject { put("attemptId",attemptId); put("expectedVersion",current) }.toString())
        }.execute { response ->
            check(response.status.isSuccess())
            check(response.contentType()?.withoutParameters() == ContentType.Application.Pdf)
            val lengthHeader = response.headers[HttpHeaders.ContentLength]
            val declaredLength = lengthHeader?.toLongOrNull()
            check(lengthHeader == null || (declaredLength != null && declaredLength in 8L..10485760L))
            // Bound the actual body and reject a truncated or inconsistent transfer.
            val data = response.bodyAsChannel().readRemaining(10485761L).readByteArray()
            try {
                check(data.size in 8..10485760)
                check(declaredLength == null || declaredLength == data.size.toLong())
                data
            } catch (failure: Exception) {
                data.fill(0)
                throw failure
            }
        }
        var accepted = false
        try {
            check(bytes.size in 8..10485760 && bytes.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray()))
            // Reject a release revoked or replaced while the PDF was being transferred.
            check(!session.isExpired() && version(attemptId) == current && !session.isExpired())
            accepted = true
            bytes
        } finally {
            if (!accepted) bytes.fill(0)
        }
    }
    fun close() = client.close()
}


/** Preview can follow one replacement. Exports must always use the exact version
 * the student reviewed and must never call this fallback. */
internal data class ScorecardPreview<T : Any>(
    val release: ResultResponse<Int?>, val index: Int, val rendered: T?
)

internal suspend fun <T : Any> StudentResultClient.previewPage(
    attemptId: String, expected: Int, target: Int,
    render: suspend (ByteArray, Int) -> T?
): ScorecardPreview<T> {
    var version = expected
    var index = target
    for (pass in 0..1) {
        when (val response = pdf(attemptId, version)) {
            is ResultResponse.Ok -> {
                val bytes = response.value
                try {
                    val page = render(bytes, index)
                    return ScorecardPreview(ResultResponse.Ok(version), index, page)
                } finally { bytes.fill(0) }
            }
            ResultResponse.Unavailable -> {
                val latest = releasedVersion(attemptId)
                val next = (latest as? ResultResponse.Ok)?.value
                if (next == null || next == version || pass == 1) {
                    return ScorecardPreview(latest, if (next == version) index else 0, null)
                }
                version = next
                index = 0
            }
        }
    }
    return ScorecardPreview(ResultResponse.Unavailable, 0, null)
}
