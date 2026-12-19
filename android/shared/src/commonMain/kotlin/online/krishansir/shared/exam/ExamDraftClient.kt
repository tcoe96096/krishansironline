package online.krishansir.shared.exam

import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import online.krishansir.shared.auth.TeacherAccessContract
import kotlin.time.Duration
import kotlin.time.TimeSource
import kotlin.time.Instant
import kotlin.time.ExperimentalTime

internal data class StartedExam(val attempt: ExamAttemptRef,val snapshot: ExamSnapshot)
internal data class ExamAttemptRef(val id: String, val testId: String, val expiresAt: String)
internal data class ServerDraft(val answers: Map<Int,Int>, val revision: Long, val remaining: Duration)
internal data class ServerExamResult(val attemptId: String, val status: String, val score: Double?, val total: Double?)
internal sealed interface ExamRpcResult<out T> {
    data class Ok<T>(val value: T) : ExamRpcResult<T>
    data object Conflict : ExamRpcResult<Nothing>
    data object Unavailable : ExamRpcResult<Nothing>
}

/** Review-only server adapter. Uses the existing draft RPCs; no legacy fallback. */
@OptIn(ExperimentalTime::class)
internal class ExamDraftClient(private val config: MobileAuthConfig, engine: HttpClientEngine?,
    private val session: VerifiedStudentSession) {
    private val mutex = Mutex()
    private val client = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    private fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
        ?: error("Invalid response")
    private fun JsonObject.rev() = this["revision"]?.jsonPrimitive?.longOrNull?.takeIf { it >= 1L }
        ?: error("Invalid revision")
    private suspend fun rpc(name: String, args: JsonObject): JsonObject {
        check(!session.isExpired())
        val response = client.post(config.projectUrl + "/rest/v1/rpc/" + name) {
            header("apikey",config.publishableKey)
            bearerAuth(session.accessToken)
            contentType(ContentType.Application.Json)
            setBody(args.toString())
        }
        check(response.status.isSuccess() && !session.isExpired())
        val raw = response.bodyAsText()
        check(raw.length <= 1000000)
        return Json.parseToJsonElement(raw).jsonObject
    }
    private fun owned(row: JsonObject, expectedTest: String, expectedId: String? = null): String {
        val id = row.str("id")
        check(TeacherAccessContract.uuid.matches(id) && (expectedId == null || id == expectedId))
        check(row.str("student_id") == session.userId && row.str("test_id") == expectedTest)
        return id
    }
    private suspend fun <T> guarded(block: suspend () -> ExamRpcResult<T>): ExamRpcResult<T> =
        mutex.withLock {
            try { block() }
            catch(e: CancellationException) { throw e }
            catch(_: Exception) { ExamRpcResult.Unavailable }
        }
    suspend fun start(testId: String): ExamRpcResult<ExamAttemptRef> = guarded {
        check(testId.isNotBlank() && testId.length <= 200)
        val row = rpc("start_test_attempt_with_draft",buildJsonObject { put("p_test_id",testId) })
        val id = owned(row,testId)
        check(row.str("status") == "in_progress")
        val expiry = row.str("expires_at")
        Instant.parse(expiry)
        ExamRpcResult.Ok(ExamAttemptRef(id,testId,expiry))
    }
    suspend fun read(attempt: ExamAttemptRef, questions: List<ExamQuestion>): ExamRpcResult<ServerDraft> = guarded {
        check(TeacherAccessContract.uuid.matches(attempt.id))
        val sent = TimeSource.Monotonic.markNow()
        val row = rpc("read_test_attempt_draft",buildJsonObject { put("p_attempt_id",attempt.id) })
        val expiry = Instant.parse(row.str("expires_at"))
        check(expiry == Instant.parse(attempt.expiresAt))
        val remaining = (expiry - Instant.parse(row.str("server_now")) - sent.elapsedNow()).coerceAtLeast(Duration.ZERO)
        val answers = row["answers"]!!.jsonObject.mapNotNull { (key,value) ->
            val index = key.toIntOrNull()?.takeIf { it.toString() == key && it in questions.indices } ?: error("Invalid question")
            if(value == JsonNull) null else {
                val option = value.jsonPrimitive.takeUnless { it.isString }?.intOrNull ?: error("Invalid option")
                check(option in questions[index].options.indices)
                index to option
            }
        }.toMap()
        ExamRpcResult.Ok(ServerDraft(answers,row.rev(),remaining))
    }
    private suspend fun saveInternal(attempt: ExamAttemptRef, questions: List<ExamQuestion>, answers: Map<Int,Int>, revision: Long): ExamRpcResult<Long> {
        check(TeacherAccessContract.uuid.matches(attempt.id) && revision in 1 until Long.MAX_VALUE)
        check(answers.all { (q,a) -> q in questions.indices && a in questions[q].options.indices })
        val row = rpc("save_test_attempt_draft",buildJsonObject {
            put("p_attempt_id",attempt.id)
            put("p_answers",buildJsonObject { answers.forEach { (q,a) -> put(q.toString(),a) } })
            put("p_expected_revision",revision)
        })
        val conflict = row["conflict"]
        if(conflict == JsonPrimitive(true)) return ExamRpcResult.Conflict
        check(conflict == JsonPrimitive(false) && row.rev() == revision+1)
        check(Instant.parse(row.str("expires_at")) == Instant.parse(attempt.expiresAt))
        return ExamRpcResult.Ok(row.rev())
    }
    suspend fun save(attempt: ExamAttemptRef, questions: List<ExamQuestion>, answers: Map<Int,Int>, revision: Long): ExamRpcResult<Long> =
        guarded { saveInternal(attempt,questions,answers,revision) }
    private suspend fun finishInternal(attempt: ExamAttemptRef, revision: Long?): ExamRpcResult<ServerExamResult> {
        check(TeacherAccessContract.uuid.matches(attempt.id))
        val row = rpc("finish_test_attempt_draft",buildJsonObject {
            put("p_attempt_id",attempt.id)
            put("p_expected_revision",revision?.let { JsonPrimitive(it) } ?: JsonNull)
        })
        owned(row,attempt.testId,attempt.id)
        val status = row.str("status")
        check(status in setOf("submitted","expired"))
        val score = row["score"]?.jsonPrimitive?.doubleOrNull
        val total = row["total_marks"]?.jsonPrimitive?.doubleOrNull
        if(status == "submitted") check(score != null && total != null && score.isFinite() && total.isFinite() && total > 0 && score in 0.0..total)
        return ExamRpcResult.Ok(ServerExamResult(attempt.id,status,score,total))
    }
    suspend fun finish(attempt: ExamAttemptRef, questions: List<ExamQuestion>, submission: ExamSession.Submission): ExamRpcResult<ServerExamResult> =
        guarded {
            if(submission.expiryOnly) {
                check(submission.expectedRevision == null && submission.answers.isEmpty())
                finishInternal(attempt,null)
            } else {
                val revision = checkNotNull(submission.expectedRevision)
                when(val saved = saveInternal(attempt,questions,submission.answers,revision)) {
                    is ExamRpcResult.Ok -> finishInternal(attempt,saved.value)
                    ExamRpcResult.Conflict -> ExamRpcResult.Conflict
                    ExamRpcResult.Unavailable -> ExamRpcResult.Unavailable
                }
            }
        }
    /** Reconcile a lost submission response against the owned attempt, never regrade locally. */
    suspend fun terminalStatus(attempt: ExamAttemptRef): ExamRpcResult<ServerExamResult?> = guarded {
        check(TeacherAccessContract.uuid.matches(attempt.id) && !session.isExpired())
        val response=client.get(config.projectUrl+"/rest/v1/test_attempts") {
            header("apikey",config.publishableKey)
            bearerAuth(session.accessToken)
            parameter("select","id,student_id,test_id,status,score,total_marks")
            parameter("id","eq."+attempt.id)
            parameter("student_id","eq."+session.userId)
            parameter("limit",2)
        }
        check(response.status.isSuccess() && !session.isExpired())
        val raw=response.bodyAsText()
        check(raw.length<=64000)
        val row=Json.parseToJsonElement(raw).jsonArray.single().jsonObject
        owned(row,attempt.testId,attempt.id)
        val status=row.str("status")
        if(status=="in_progress") ExamRpcResult.Ok(null)
        else {
            check(status in setOf("submitted","expired"))
            val score=row["score"]?.jsonPrimitive?.doubleOrNull
            val total=row["total_marks"]?.jsonPrimitive?.doubleOrNull
            if(status=="submitted") check(score!=null && total!=null && score.isFinite() && total.isFinite() && total>0 && score in 0.0..total)
            ExamRpcResult.Ok(ServerExamResult(attempt.id,status,score,total))
        }
    }
    /** Review-only endpoint: exact private attempt snapshot projected by server. */
    suspend fun snapshot(attempt: ExamAttemptRef, language: String = "en"): ExamRpcResult<ExamSnapshot> = guarded {
        check(language in setOf("en","hi") && TeacherAccessContract.uuid.matches(attempt.id))
        val sent=TimeSource.Monotonic.markNow()
        val row=rpc("ksol_read_mobile_exam_snapshot",buildJsonObject { put("p_attempt_id",attempt.id) })
        check(row.str("attempt_id")==attempt.id && row.str("test_id")==attempt.testId)
        ExamRpcResult.Ok(parseSnapshot(row,attempt,language,sent))
    }
    /** Atomic start and snapshot; no fallback to legacy start and no automatic retry. */
    suspend fun startWithSnapshot(testId:String,language:String="en"):ExamRpcResult<StartedExam> = guarded {
        check(testId.isNotBlank() && testId.length<=200 && language in setOf("en","hi"))
        val sent=TimeSource.Monotonic.markNow()
        val row=rpc("ksol_start_mobile_exam",buildJsonObject { put("p_test_id",testId) })
        val id=row.str("attempt_id")
        check(TeacherAccessContract.uuid.matches(id) && row.str("test_id")==testId)
        val attempt=ExamAttemptRef(id,testId,row.str("expires_at"))
        ExamRpcResult.Ok(StartedExam(attempt,parseSnapshot(row,attempt,language,sent)))
    }
    private fun parseSnapshot(row:JsonObject,attempt:ExamAttemptRef,language:String,sent:kotlin.time.TimeMark):ExamSnapshot {
        check(row.keys==setOf("attempt_id","test_id","expires_at","server_now","revision","answers","questions"))
        check(row.str("attempt_id")==attempt.id && row.str("test_id")==attempt.testId)
        val expiry=Instant.parse(row.str("expires_at"))
        check(expiry==Instant.parse(attempt.expiresAt))
        val remaining=(expiry-Instant.parse(row.str("server_now"))-sent.elapsedNow()).coerceAtLeast(Duration.ZERO)
        val questions=ExamSnapshotContract.questions(row["questions"]!!.jsonArray,language)
        val answers=row["answers"]!!.jsonObject.mapNotNull { (key,value) ->
            val i=key.toIntOrNull()?.takeIf { it.toString()==key && it in questions.indices } ?: error("Invalid index")
            if(value==JsonNull) null else {
                val option=value.jsonPrimitive.takeUnless { it.isString }?.intOrNull ?: error("Invalid option")
                check(option in questions[i].options.indices)
                i to option
            }
        }.toMap()
        return ExamSnapshot(questions,ServerDraft(answers,row.rev(),remaining))
    }
    /** List existing attempts only; no attempt is created by this query. */
    suspend fun activeAttempts(): ExamRpcResult<List<ExamAttemptRef>> = guarded {
        check(!session.isExpired())
        val response=client.get(config.projectUrl+"/rest/v1/test_attempts") {
            header("apikey",config.publishableKey)
            bearerAuth(session.accessToken)
            parameter("select","id,student_id,test_id,status,expires_at")
            parameter("student_id","eq."+session.userId)
            parameter("status","eq.in_progress")
            parameter("order","expires_at.asc,id.asc")
            parameter("limit",50)
        }
        check(response.status.isSuccess() && !session.isExpired())
        val body=response.bodyAsText()
        check(body.length<=128000)
        val rows=Json.parseToJsonElement(body).jsonArray
        check(rows.size<=50)
        val attempts=rows.map {
            val row=it.jsonObject
            val test=row.str("test_id")
            check(test.isNotBlank() && test.length<=200 && row.str("status")=="in_progress")
            val id=owned(row,test)
            val expiry=row.str("expires_at")
            Instant.parse(expiry)
            ExamAttemptRef(id,test,expiry)
        }
        check(attempts.map { it.id }.distinct().size==attempts.size)
        ExamRpcResult.Ok(attempts)
    }
    fun close() = client.close()
}
