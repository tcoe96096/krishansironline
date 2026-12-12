package online.krishansir.shared.exam

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds
import kotlin.test.*

class ExamDraftClientTest {
    private val student = "11111111-1111-4111-8111-111111111111"
    private val attempt = ExamAttemptRef("22222222-2222-4222-8222-222222222222","class10-test","2026-12-07T17:30:00Z")
    private val questions = listOf(ExamQuestion("q1","Fixture",listOf("A","B")))
    private fun client(engine: MockEngine) = ExamDraftClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),engine,
        VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+3600.seconds))

    @Test fun manualFinishMustSaveBeforeFinishing() = runTest {
        val calls = mutableListOf<String>()
        val api = client(MockEngine { request ->
            calls.add(request.url.encodedPath.substringAfterLast('/'))
            assertEquals("Bearer fixture",request.headers[HttpHeaders.Authorization])
            when(calls.last()) {
                "save_test_attempt_draft" -> respond("""{"conflict":false,"revision":2,"expires_at":"2026-12-07T17:30:00Z"}""")
                "finish_test_attempt_draft" -> respond("""{"id":"${attempt.id}","student_id":"$student","test_id":"${attempt.testId}","status":"submitted","score":1,"total_marks":1}""")
                else -> error("Unexpected call")
            }
        })
        try {
            val result = api.finish(attempt,questions,ExamSession.Submission(mapOf(0 to 1),1,false))
            assertIs<ExamRpcResult.Ok<ServerExamResult>>(result)
            assertEquals(listOf("save_test_attempt_draft","finish_test_attempt_draft"),calls)
        } finally { api.close() }
    }

    @Test fun deadlineFinishNeverSavesLocalAnswersAndAcceptsVerifiedZeroScore() = runTest {
        val calls=mutableListOf<String>()
        val api=client(MockEngine { request ->
            calls.add(request.url.encodedPath.substringAfterLast('/'))
            assertEquals("Bearer fixture",request.headers[HttpHeaders.Authorization])
            assertEquals("finish_test_attempt_draft",calls.last())
            respond("""{"id":"${attempt.id}","student_id":"$student","test_id":"${attempt.testId}","status":"submitted","score":0,"total_marks":1}""")
        })
        try {
            val value=assertIs<ExamRpcResult.Ok<ServerExamResult>>(api.finish(attempt,questions,ExamSession.Submission(emptyMap(),null,true))).value
            assertEquals(0.0,value.score)
            assertEquals(listOf("finish_test_attempt_draft"),calls)
        } finally { api.close() }
    }
    @Test fun conflictNeverFinishes() = runTest {
        val api = client(MockEngine { request ->
            assertTrue(request.url.encodedPath.endsWith("save_test_attempt_draft"))
            respond("""{"conflict":true,"revision":3}""")
        })
        try { assertIs<ExamRpcResult.Conflict>(api.finish(attempt,questions,ExamSession.Submission(mapOf(0 to 1),1,false))) }
        finally { api.close() }
    }
}
