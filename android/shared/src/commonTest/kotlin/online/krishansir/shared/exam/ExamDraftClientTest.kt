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

    private suspend fun checkInterruptedSave(
        answer: Int, revision: Long, shouldRecover: Boolean,
        now: String = "2026-12-07T17:28:00Z", manual: Boolean = false, conflict: Boolean = false
    ) {
        val calls = mutableListOf<String>()
        var reads = 0
        val api = client(MockEngine { request ->
            calls.add(request.url.encodedPath.substringAfterLast('/'))
            when (calls.last()) {
                "read_test_attempt_draft" -> {
                    reads++
                    val values = if (reads == 1) "{}" else """{"0":$answer}"""
                    val rev = if (reads == 1) 1L else revision
                    val time = if (reads == 1) "2026-12-07T17:27:00Z" else now
                    respond("""{"answers":$values,"revision":$rev,"server_now":"$time","expires_at":"${attempt.expiresAt}"}""")
                }
                "save_test_attempt_draft" -> if (conflict) respond("""{"conflict":true,"revision":2}""")
                    else respond("", HttpStatusCode.ServiceUnavailable)
                "test_attempts" -> respond("""[{"id":"${attempt.id}","student_id":"$student","test_id":"${attempt.testId}","status":"in_progress"}]""")
                else -> error("Unexpected request")
            }
        })
        try {
            val controller = assertNotNull(ExamSyncController.resume(api, attempt, questions))
            assertTrue(controller.answer(0, 1))
            assertFalse(if (manual) controller.finish() else controller.autosave())
            val locked = when {
                manual -> DraftSync.AwaitingServer
                conflict -> DraftSync.Conflict
                else -> DraftSync.Unavailable
            }
            assertEquals(locked, controller.state.value.phase)
            val before = controller.countdownSeconds()
            assertEquals(shouldRecover, controller.reconcile())
            val state = controller.state.value
            assertEquals(if (shouldRecover) DraftSync.Ready else locked, state.phase)
            assertEquals(shouldRecover, state.answersAcknowledged)
            assertEquals(if (shouldRecover) 2L else 1L, state.acknowledgedRevision)
            assertEquals(mapOf(0 to 1), state.answers)
            assertTrue(controller.countdownSeconds() <= before)
            if (shouldRecover) assertTrue(state.remainingSeconds in 1L..120L)
            if (now == attempt.expiresAt) assertEquals(0L, controller.countdownSeconds())
            assertEquals(if (manual || conflict) 1 else 2, reads)
            assertEquals(1, calls.count { it == "save_test_attempt_draft" })
            assertFalse("finish_test_attempt_draft" in calls)
        } finally { api.close() }
    }

    @Test fun retryOnlyWritesAgainstAnUnchangedActiveDraft() = runTest {
        suspend fun exercise(revision: Long, answers: String, expectedWrites: Int, recovered: Boolean,
                             now: String = "2026-12-07T17:28:00Z", conflict: Boolean = false) {
            var reads = 0
            var writes = 0
            val api = client(MockEngine { request ->
                when (request.url.encodedPath.substringAfterLast('/')) {
                    "read_test_attempt_draft" -> {
                        val first = ++reads == 1
                        val values = if (first) "{}" else answers
                        val rev = if (first) 1L else revision
                        val time = if (first) "2026-12-07T17:27:00Z" else now
                        respond("""{"answers":$values,"revision":$rev,"server_now":"$time","expires_at":"${attempt.expiresAt}"}""")
                    }
                    "save_test_attempt_draft" -> {
                        writes++
                        if (writes == 1) respond("", HttpStatusCode.ServiceUnavailable)
                        else respond("""{"conflict":$conflict,"revision":2,"expires_at":"${attempt.expiresAt}"}""")
                    }
                    "test_attempts" -> respond("""[{"id":"${attempt.id}","student_id":"$student","test_id":"${attempt.testId}","status":"in_progress"}]""")
                    else -> fail("Unexpected request")
                }
            })
            try {
                val controller = assertNotNull(ExamSyncController.resume(api, attempt, questions))
                assertTrue(controller.answer(0, 1))
                assertFalse(controller.autosave())
                assertEquals(recovered, controller.retryUnsavedAnswers())
                assertEquals(mapOf(0 to 1), controller.state.value.answers)
                assertEquals(recovered, controller.state.value.answersAcknowledged)
                if (conflict) assertEquals(DraftSync.Conflict, controller.state.value.phase)
                if (recovered || conflict) assertFalse(controller.retryUnsavedAnswers())
                assertEquals(expectedWrites, writes)
            } finally { api.close() }
        }
        exercise(1, "{}", 2, true)
        exercise(2, """{"0":1}""", 1, true)
        exercise(1, """{"0":0}""", 1, false)
        exercise(2, """{"0":0}""", 1, false)
        exercise(1, "{}", 1, false, now="2026-12-07T17:30:00Z")
        exercise(1, "{}", 2, false, conflict=true)
    }

    @Test fun reloadCannotExtendAttemptOrReopenExpiredDraft() = runTest {
        var reads = 0
        val api = client(MockEngine { request ->
            when (request.url.encodedPath.substringAfterLast('/')) {
                "read_test_attempt_draft" -> {
                    val now = when (++reads) {
                        1 -> "2026-12-07T17:29:00Z"
                        2 -> "2026-12-07T17:26:00Z"
                        else -> attempt.expiresAt
                    }
                    respond("""{"answers":{},"revision":$reads,"server_now":"$now","expires_at":"${attempt.expiresAt}"}""")
                }
                "save_test_attempt_draft" -> respond("", HttpStatusCode.ServiceUnavailable)
                else -> fail("Unexpected request")
            }
        })
        try {
            val original = assertNotNull(ExamSyncController.resume(api, attempt, questions))
            assertTrue(original.answer(0, 1))
            assertFalse(original.autosave())
            val restored = assertNotNull(original.reloadSavedDraft())
            assertTrue(restored.countdownSeconds() in 1L..60L)
            assertTrue(restored.answer(0, 1))
            assertFalse(restored.autosave())
            assertNull(restored.reloadSavedDraft())
            assertEquals(0L, restored.countdownSeconds())
            assertFalse(restored.retryUnsavedAnswers())
            assertEquals(3, reads)
        } finally { api.close() }
    }

    @Test fun lostAcknowledgementCanRecoverWithoutAnotherWrite() = runTest {
        checkInterruptedSave(1, 2, true)
    }
    @Test fun mismatchedStaleSkippedOrExpiredDraftStaysLocked() = runTest {
        checkInterruptedSave(0, 2, false)
        checkInterruptedSave(1, 1, false)
        checkInterruptedSave(1, 3, false)
        checkInterruptedSave(1, 2, false, now = "2026-12-07T17:30:00Z")
    }
    @Test fun conflictAndAmbiguousSubmissionNeverAutoResume() = runTest {
        checkInterruptedSave(1, 2, false, manual = true)
        checkInterruptedSave(1, 2, false, conflict = true)
    }
}
