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
    private val reviewBody = """{"student_id":"$student","attempt_id":"$attempt","title":{"en":"Quiz","hi":"परीक्षा"},
        "score":1,"total_marks":3,"questions":[
        {"question":{"hi":"पहला"},"options":{"hi":["एक","दो"]},"selected":0,"correct":0,"explanation":{"hi":"कारण"}},
        {"question":"Second","options":[{"en":"A"},{"en":"B"}],"selected":1,"correct":0},
        {"question":"Third","options":["A","B"],"selected":null,"correct":1}]}"""

    @Test fun reviewUsesOwnedSnapshotAndIncludesSkippedQuestions() = runTest {
        val api = client(MockEngine { req ->
            assertEquals(HttpMethod.Post, req.method)
            assertEquals("/rest/v1/rpc/ksol_my_complete_test_review", req.url.encodedPath)
            respond(reviewBody)
        })
        try {
            val review = assertNotNull((api.review(attempt,"hi") as? ResultResponse.Ok)?.value)
            assertEquals(listOf(1,2,3), review.items.map { it.group })
            val report = review.document()
            listOf("परीक्षा","पहला","कारण","Second","Third","आपका उत्तर: छोड़े","सही उत्तर: 2. B").forEach {
                assertTrue(it in report)
            }
        } finally { api.close() }
    }

    @Test fun reviewRejectsForeignAndMalformedQuestions() {
        for (body in listOf(reviewBody.replace(student,attempt),reviewBody.replace(attempt,student),
                reviewBody.replace("\"correct\":0","\"correct\":5"),reviewBody.replace("\"selected\":null","\"selected\":-1"))) {
            assertFails { parseTestReview(body,student,attempt,"hi") }
        }
    }

    @Test fun reviewDistinguishesRemainingAttemptsFromDenial() = runTest {
        for (code in listOf("55000","42501")) {
            val api = client(MockEngine { respond("""{"code":"$code"}""", HttpStatusCode.BadRequest) })
            try {
                if (code == "55000") assertEquals(ResultResponse.Ok(null),api.review(attempt,"en"))
                else assertEquals(ResultResponse.Unavailable,api.review(attempt,"en"))
            } finally { api.close() }
        }
    }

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
    @Test fun historySendsVerifiedStudentBearerAndRejectsDuplicateAttempts() = runTest {
        val row = """{"id":"$attempt","student_id":"$student","test_id":"test","status":"submitted","started_at":"2026-12-07","score":2,"total_marks":4}"""
        val api = client(MockEngine { req ->
            assertEquals(HttpMethod.Get, req.method)
            assertEquals("Bearer fixture", req.headers[HttpHeaders.Authorization])
            assertEquals("sb_publishable_fixture", req.headers["apikey"])
            assertEquals("eq.$student", req.url.parameters["student_id"])
            assertEquals("50", req.url.parameters["limit"])
            respond("[$row,$row]")
        })
        try { assertIs<ResultResponse.Unavailable>(api.history()) }
        finally { api.close() }
    }
    @Test fun expiredSessionCannotRequestHistoryOrReleasedVersion() = runTest {
        var calls = 0
        val api = StudentResultClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { calls++; error("Unexpected network request") },
            VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()-1.seconds))
        try {
            assertIs<ResultResponse.Unavailable>(api.history())
            assertIs<ResultResponse.Unavailable>(api.releasedVersion(attempt))
            assertEquals(0,calls)
        } finally { api.close() }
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

    @Test fun oversizedHistoryIsRejectedBeforeUnboundedTextAllocation() = runTest {
        val api = client(MockEngine { respond(" ".repeat(512001)) })
        try { assertIs<ResultResponse.Unavailable>(api.history()) }
        finally { api.close() }
    }

    @Test fun pdfRejectsInvalidOrInconsistentContentLength() = runTest {
        for (length in listOf("invalid", "7", "11", "10485761")) {
            var downloads = 0
            val api = client(MockEngine { req ->
                when (req.url.encodedPath.substringAfterLast('/')) {
                    "ksol_my_released_result_version" -> respond("1")
                    "ksol-result-pdf-download" -> {
                        downloads++
                        respond("%PDF-data", headers = headersOf(
                            HttpHeaders.ContentType to listOf("application/pdf"),
                            HttpHeaders.ContentLength to listOf(length)))
                    }
                    else -> error("Unexpected endpoint")
                }
            })
            try {
                assertIs<ResultResponse.Unavailable>(api.pdf(attempt))
                assertEquals(1, downloads)
            } finally { api.close() }
        }
    }

}
