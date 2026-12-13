package online.krishansir.shared.results

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds
import kotlin.test.*

class StudentResultClientTest {
    private val student = "11111111-1111-4111-8111-111111111111"
    private val attempt = "22222222-2222-4222-8222-222222222222"
    private fun client(engine: MockEngine) = StudentResultClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),engine,
        VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+3600.seconds))
    @Test fun releaseRecoversFromTemporaryFailureWithoutRequestingPdf() = runTest {
        var calls = 0
        val waits = mutableListOf<Pair<Int, Boolean>>()
        val api = client(MockEngine { req ->
            assertTrue(req.url.encodedPath.endsWith("ksol_my_released_result_version"))
            when (++calls) {
                1 -> respond("", HttpStatusCode.ServiceUnavailable)
                2 -> respond("null")
                else -> respond("4")
            }
        })
        try {
            assertEquals(ResultResponse.Ok(4), api.awaitRelease(attempt) { n, failed -> waits.add(n to failed) })
            assertEquals(listOf(1 to true, 2 to false), waits)
            assertEquals(3, calls)
        } finally { api.close() }
    }

    @Test fun releaseChecksAreBoundedAndStopOnDeniedOrInvalidResponse() = runTest {
        suspend fun verify(status: HttpStatusCode, body: String, expected: Int, pending: Boolean = false) {
            var calls = 0
            val api = client(MockEngine { req ->
                assertTrue(req.url.encodedPath.endsWith("ksol_my_released_result_version"))
                calls++
                respond(body, status)
            })
            try {
                val response = api.awaitRelease(attempt) { _, _ -> }
                if (pending) assertEquals(ResultResponse.Ok(null), response)
                else assertIs<ResultResponse.Unavailable>(response)
                assertEquals(expected, calls)
            } finally { api.close() }
        }
        verify(HttpStatusCode.OK, "null", 5, true)
        verify(HttpStatusCode.BadGateway, "", 5)
        verify(HttpStatusCode.Unauthorized, "", 1)
        verify(HttpStatusCode.Forbidden, "", 1)
        verify(HttpStatusCode.TooManyRequests, "", 1)
        verify(HttpStatusCode.OK, "0", 1)
    }

    @Test fun unreleasedResultDoesNotRequestPdf() = runTest {
        var calls = 0
        val api = client(MockEngine { req ->
            calls++
            assertTrue(req.url.encodedPath.endsWith("ksol_my_released_result_version"))
            respond("null")
        })
        try { assertIs<ResultResponse.Unavailable>(api.pdf(attempt)); assertEquals(1,calls) }
        finally { api.close() }
    }
    @Test fun alertCheckOnlyReadsOwnAttemptsWithoutTestMetadata() = runTest {
        val api = client(MockEngine { req ->
            assertEquals(HttpMethod.Get, req.method)
            assertEquals("/rest/v1/test_attempts", req.url.encodedPath)
            assertEquals("eq.$student", req.url.parameters["student_id"])
            assertEquals("id,student_id,test_id,status,started_at,score,total_marks", req.url.parameters["select"])
            respond("[]")
        })
        try { assertIs<ResultResponse.Ok<*>>(api.history(includeTestDetails=false)) }
        finally { api.close() }
    }
    @Test fun rejectsForeignHistory() = runTest {
        val api = client(MockEngine { req ->
            assertEquals("eq."+student,req.url.parameters["student_id"])
            respond("""[{"id":"$attempt","student_id":"other","test_id":"test","status":"submitted","started_at":"2026-12-07","score":2,"total_marks":4}]""")
        })
        try { assertIs<ResultResponse.Unavailable>(api.history()) }
        finally { api.close() }
    }
    @Test fun replacedReleaseDuringTransferIsRejected() = runTest {
        var checks = 0
        val api = client(MockEngine { req ->
            when(req.url.encodedPath.substringAfterLast('/')) {
                "ksol_my_released_result_version" -> { checks++; respond(if (checks == 1) "1" else "2") }
                "ksol-result-pdf-download" -> respond("%PDF-fixture",headers=headersOf(HttpHeaders.ContentType,"application/pdf"))
                else -> error("Unexpected endpoint")
            }
        })
        try {
            assertIs<ResultResponse.Unavailable>(api.pdf(attempt, 1))
            assertEquals(2, checks)
        } finally { api.close() }
    }

    @Test fun nullMetadataDoesNotCreateFalseCategoryOrTitle() = runTest {
        val api = client(MockEngine {
            respond("""[{"id":"$attempt","student_id":"$student","test_id":"test","status":"submitted","started_at":"2026-12-07","score":0,"total_marks":4,"tests":{"audience_type":"competitive","target_exam":null,"title":{"en":null,"hi":null}}}]""")
        })
        try {
            val value=assertIs<ResultResponse.Ok<List<ResultAttempt>>>(api.history()).value.single()
            assertNull(value.category)
            assertNull(value.title)
            assertEquals(0.0,value.score)
        } finally { api.close() }
    }
    @Test fun authorizedVersionThenPdf() = runTest {
        val api = client(MockEngine { req ->
            assertEquals("Bearer fixture",req.headers[HttpHeaders.Authorization])
            when(req.url.encodedPath.substringAfterLast('/')) {
                "ksol_my_released_result_version" -> respond("1")
                "ksol-result-pdf-download" -> respond("%PDF-fixture",headers=headersOf(HttpHeaders.ContentType,"application/pdf"))
                else -> error("Unexpected endpoint")
            }
        })
        try { assertIs<ResultResponse.Ok<ByteArray>>(api.pdf(attempt)) }
        finally { api.close() }
    }

    @Test fun replacementPreviewsFirstPageAndClearsTemporaryBytes() = runTest {
        var downloads = 0
        var captured: ByteArray? = null
        val api = client(MockEngine { req ->
            when(req.url.encodedPath.substringAfterLast('/')) {
                "ksol_my_released_result_version" -> respond("2")
                "ksol-result-pdf-download" -> {
                    downloads++
                    respond("%PDF-new",headers=headersOf(HttpHeaders.ContentType,"application/pdf"))
                }
                else -> error("Unexpected endpoint")
            }
        })
        try {
            assertIs<ResultResponse.Unavailable>(api.pdf(attempt, 1))
            assertEquals(0, downloads)
            val result = api.previewPage(attempt, 1, 5) { bytes, index ->
                captured = bytes
                assertEquals(0, index)
                bytes.decodeToString()
            }
            assertEquals(ResultResponse.Ok(2), result.release)
            assertEquals("%PDF-new", result.rendered)
            assertEquals(0, result.index)
            assertTrue(assertNotNull(captured).all { it == 0.toByte() })
            assertEquals(1, downloads)
        } finally { api.close() }
    }

    @Test fun revokedOrContinuouslyChangingResultNeverRenders() = runTest {
        for (revoked in listOf(true, false)) {
            var checks = 0
            val api = client(MockEngine { req ->
                assertTrue(req.url.encodedPath.endsWith("ksol_my_released_result_version"))
                checks++
                respond(if (revoked) "null" else (checks + 1).toString())
            })
            try {
                val result = api.previewPage<String>(attempt, 1, 4) { _, _ -> fail("Unexpected preview") }
                assertNull(result.rendered)
                assertEquals(0, result.index)
                assertEquals(if (revoked) 2 else 4, checks)
            } finally { api.close() }
        }
    }
}
