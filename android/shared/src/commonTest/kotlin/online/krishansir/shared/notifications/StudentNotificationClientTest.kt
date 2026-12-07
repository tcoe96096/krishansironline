package online.krishansir.shared.notifications

import io.ktor.client.engine.mock.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.*
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds
import kotlin.test.*

class StudentNotificationClientTest {
    private val student = "11111111-1111-4111-8111-111111111111"
    private val notice = "22222222-2222-4222-8222-222222222222"
    @Test fun ownReceiptsOnly() = runTest {
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                when(request.url.encodedPath.substringAfterLast('/')) {
                    "student_notifications" -> respond("""[{"id":"$notice","title":{"en":"Test"},"body":{"hi":"सूचना"},"source_type":"test","priority":"normal","published_at":"2026-12-07T12:00:00Z"}]""")
                    "student_notification_reads" -> {
                        assertEquals("eq."+student,request.url.parameters["student_id"])
                        respond("""[{"notification_id":"$notice","student_id":"$student"}]""")
                    }
                    else -> error("Unexpected path")
                }
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try { assertTrue(assertIs<NoticeResponse.Loaded>(api.load()).items.single().read) }
        finally { api.close() }
    }
    @Test fun invisibleNoticeCannotBeMarkedRead() = runTest {
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                calls++
                assertTrue(request.url.encodedPath.endsWith("student_notifications"))
                respond("[]")
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try { assertFalse(api.markRead(notice)); assertEquals(1,calls) }
        finally { api.close() }
    }
    @Test fun markReadRequiresConfirmedOwnReceipt() = runTest {
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                calls++
                when(calls) {
                    1 -> respond("""[{"id":"$notice"}]""")
                    2 -> {
                        assertEquals("resolution=ignore-duplicates,return=minimal",request.headers["Prefer"])
                        respond("",status=io.ktor.http.HttpStatusCode.Created)
                    }
                    3 -> {
                        assertEquals("eq."+student,request.url.parameters["student_id"])
                        respond("""[{"notification_id":"$notice","student_id":"$student"}]""")
                    }
                    else -> error("Unexpected call")
                }
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try { assertTrue(api.markRead(notice)); assertEquals(3,calls) }
        finally { api.close() }
    }
}
