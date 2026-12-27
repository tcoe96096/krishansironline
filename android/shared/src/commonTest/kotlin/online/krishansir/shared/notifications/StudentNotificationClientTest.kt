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
    @Test fun materialRequiresSameVisibleNoticeAndTarget() = runTest {
        val target = "33333333-3333-4333-8333-333333333333"
        val item = StudentNotice(notice, emptyMap(), emptyMap(), "material", "normal", "", true, target)
        val row = """{"id":"$notice","source_type":"material","source_id":"$target"}"""
        var payload = "[$row]"
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                calls++
                assertEquals("eq.$notice", request.url.parameters["id"])
                respond(payload)
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            assertNull(api.visibleTest(item))
            assertNull(api.visibleMaterial(item.copy(sourceId="invalid")))
            assertEquals(0, calls)
            assertEquals(target, api.visibleMaterial(item))
            for (bad in listOf("[]", "[$row,$row]", "[$row]".replace(target,student),
                "[$row]".replace(notice,student), "[$row]".replace("material","test"))) {
                payload = bad
                assertNull(api.visibleMaterial(item))
            }
            assertEquals(6, calls)
        } finally { api.close() }
    }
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
    @Test fun duplicateOrForeignReceiptsRejectEntireInbox() = runTest {
        val item = """{"id":"$notice","title":{"en":"Test"},"body":{"hi":"सूचना"},"source_type":"test","priority":"normal","published_at":"2026-12-07T12:00:00Z"}"""
        val own = """{"notification_id":"$notice","student_id":"$student"}"""
        val foreign = """{"notification_id":"$notice","student_id":"$notice"}"""
        var receipts = "[$own,$own]"
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                when(request.url.encodedPath.substringAfterLast('/')) {
                    "student_notifications" -> respond("[$item]")
                    "student_notification_reads" -> respond(receipts)
                    else -> error("Unexpected path")
                }
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            assertIs<NoticeResponse.Unavailable>(api.load())
            receipts = "[$foreign]"
            assertIs<NoticeResponse.Unavailable>(api.load())
            receipts = "[]"
            assertFalse(assertIs<NoticeResponse.Loaded>(api.load()).items.single().read)
        } finally { api.close() }
    }
    @Test fun duplicateInboxRowsAreRejectedBeforeReceiptLookup() = runTest {
        val item = """{"id":"$notice","title":{"en":"Test"},"body":{"hi":"सूचना"},"source_type":"test","priority":"normal","published_at":"2026-12-07T12:00:00Z"}"""
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                calls++
                assertTrue(request.url.encodedPath.endsWith("student_notifications"))
                respond("[$item,$item]")
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            assertIs<NoticeResponse.Unavailable>(api.load())
            assertEquals(1,calls)
        } finally { api.close() }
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

    @Test fun invalidNoticeIdNeverSendsAuthenticatedRequest() = runTest {
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine {
                calls++
                error("Invalid ID must not reach the network")
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            assertFalse(api.markRead("not-a-uuid"))
            assertEquals(0,calls)
        } finally { api.close() }
    }

    @Test fun foreignOrDuplicateConfirmationNeverMarksNoticeRead() = runTest {
        val own = """{"notification_id":"$notice","student_id":"$student"}"""
        val foreign = """{"notification_id":"$notice","student_id":"$notice"}"""
        var confirmation = "[$foreign]"
        var calls = 0
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { request ->
                calls++
                when(request.method.value) {
                    "POST" -> respond("",status=io.ktor.http.HttpStatusCode.Created)
                    else -> if(request.url.encodedPath.endsWith("student_notifications"))
                        respond("""[{"id":"$notice"}]""")
                    else respond(confirmation)
                }
            }, VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            assertFalse(api.markRead(notice))
            confirmation = "[$own,$own]"
            assertFalse(api.markRead(notice))
            assertEquals(6,calls)
        } finally { api.close() }
    }

    @Test fun invalidOrInconsistentDeclaredResponseSizeRejectsInbox() = runTest {
        var lengths = listOf("1500001")
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { respond("[]",headers=io.ktor.http.headersOf("Content-Length" to lengths)) },
            VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try {
            for (invalid in listOf(listOf("1500001"),listOf("-1"),listOf("invalid"),
                listOf("1"),listOf("2","2"))) {
                lengths = invalid
                assertIs<NoticeResponse.Unavailable>(api.load())
            }
            lengths = listOf("2")
            assertTrue(assertIs<NoticeResponse.Loaded>(api.load()).items.isEmpty())
            lengths = emptyList()
            assertTrue(assertIs<NoticeResponse.Loaded>(api.load()).items.isEmpty())
        } finally { api.close() }
    }

    @Test fun oversizedInboxIsRejectedAtTheResponseByteLimit() = runTest {
        val api = StudentNotificationClient(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            MockEngine { respond(" ".repeat(1500001)) },
            VerifiedStudentSession(student,"fixture",TimeSource.Monotonic.markNow()+60.seconds))
        try { assertIs<NoticeResponse.Unavailable>(api.load()) }
        finally { api.close() }
    }

}
