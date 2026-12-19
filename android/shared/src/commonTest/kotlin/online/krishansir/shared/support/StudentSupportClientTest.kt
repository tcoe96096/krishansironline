package online.krishansir.shared.support

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds
import kotlin.test.*

class StudentSupportClientTest {
    private val owner="11111111-1111-4111-8111-111111111111"
    private val ticket="22222222-2222-4222-8222-222222222222"
    private val message="33333333-3333-4333-8333-333333333333"
    private fun client(engine:MockEngine)=StudentSupportClient(
        MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
        VerifiedStudentSession(owner,"fixture",TimeSource.Monotonic.markNow()+3600.seconds),engine
    )

    @Test fun conversationIsTicketScopedAndRejectsForeignRows()=runTest {
        val api=client(MockEngine { request ->
            assertEquals(HttpMethod.Get,request.method)
            assertEquals("/rest/v1/support_ticket_messages",request.url.encodedPath)
            assertEquals("eq."+ticket,request.url.parameters["ticket_id"])
            assertEquals("Bearer fixture",request.headers[HttpHeaders.Authorization])
            respond("""[{"id":"$message","ticket_id":"$ticket","sender_id":"$owner","body":"Hello","created_at":"2026-12-19T10:00:00Z"}]""")
        })
        try {
            val row=assertNotNull(api.messages(ticket)).single()
            assertEquals(message,row.id)
            assertEquals(owner,row.senderId)
        } finally { api.close() }

        val invalid=client(MockEngine {
            respond("""[{"id":"$message","ticket_id":"$owner","sender_id":"$owner","body":"Foreign","created_at":"2026-12-19T10:00:00Z"}]""")
        })
        try { assertNull(invalid.messages(ticket)) } finally { invalid.close() }
    }

    @Test fun sendMessageRequiresServerConfirmedSender()=runTest {
        val api=client(MockEngine { request ->
            assertEquals(HttpMethod.Post,request.method)
            assertEquals("/rest/v1/support_ticket_messages",request.url.encodedPath)
            assertEquals("return=representation",request.headers["Prefer"])
            respond("""[{"id":"$message","ticket_id":"$ticket","sender_id":"$owner","body":"Need help","created_at":"2026-12-19T10:00:00Z"}]""",HttpStatusCode.Created)
        })
        try {
            val saved=assertNotNull(api.sendMessage(ticket,"Need help"))
            assertEquals(owner,saved.senderId)
            assertEquals("Need help",saved.body)
        } finally { api.close() }
    }

    @Test fun readReceiptRequiresConfirmedOwnReceipt()=runTest {
        var calls=0
        val api=client(MockEngine { request ->
            calls++
            when(calls) {
                1 -> {
                    assertEquals(HttpMethod.Post,request.method)
                    assertEquals("/rest/v1/support_ticket_message_reads",request.url.encodedPath)
                    assertEquals("resolution=ignore-duplicates,return=minimal",request.headers["Prefer"])
                    respond("",HttpStatusCode.Created)
                }
                2 -> {
                    assertEquals(HttpMethod.Get,request.method)
                    assertEquals("eq."+owner,request.url.parameters["reader_id"])
                    respond("""[{"message_id":"$message","reader_id":"$owner"}]""")
                }
                else -> error("Unexpected request")
            }
        })
        try {
            assertTrue(api.markRead(ticket,listOf(message)))
            assertEquals(2,calls)
            assertFalse(api.markRead(ticket,listOf("invalid")))
        } finally { api.close() }
    }
}
