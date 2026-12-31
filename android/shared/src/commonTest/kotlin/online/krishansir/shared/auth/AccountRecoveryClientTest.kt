package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import io.ktor.http.content.TextContent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import kotlin.test.*

class AccountRecoveryClientTest {
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")

    @Test fun sendOtpUsesExistingEdgeFunctionAndHandlesStatuses() = runTest {
        var calls = 0
        val client = NativeEmailRecoveryClient(config, MockEngine { req ->
            calls++
            assertEquals("/functions/v1/ksol-student-email", req.url.encodedPath)
            assertEquals("sb_publishable_fixture", req.headers["apikey"])
            val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
            assertEquals("recovery", body["kind"]?.jsonPrimitive?.content)
            assertEquals("send", body["op"]?.jsonPrimitive?.content)
            assertEquals("student@example.com", body["email"]?.jsonPrimitive?.content)
            when (calls) {
                1 -> respond("""{"ok":true}""")
                2 -> respond("""{"ok":false}""")
                3 -> respond("", HttpStatusCode.TooManyRequests)
                else -> respond("", HttpStatusCode.ServiceUnavailable)
            }
        })
        try {
            assertEquals(RecoverySendResult.Sent, client.sendOtp(" Student@Example.com "))
            assertEquals(RecoverySendResult.Unavailable, client.sendOtp("student@example.com"))
            assertEquals(RecoverySendResult.RateLimited, client.sendOtp("student@example.com"))
            assertEquals(RecoverySendResult.Unavailable, client.sendOtp("student@example.com"))
        } finally { client.close() }
    }

    @Test fun sendOtpBlocksMobileAliasesAndInvalidEmailsLocally() = runTest {
        val client = NativeEmailRecoveryClient(config, MockEngine { error("No network allowed") })
        try {
            assertEquals(RecoverySendResult.SyntheticMobileAlias, client.sendOtp("9876543210"))
            assertEquals(RecoverySendResult.SyntheticMobileAlias, client.sendOtp("+91 9876543210"))
            assertEquals(RecoverySendResult.SyntheticMobileAlias, client.sendOtp("student.919876543210@login.krishansir.online"))
            assertEquals(RecoverySendResult.InvalidEmail, client.sendOtp("not-an-email"))
            assertEquals(RecoverySendResult.InvalidEmail, client.sendOtp("a@b"))
        } finally { client.close() }
    }

    @Test fun verifyAndResetHandlesValidInvalidAndRateLimited() = runTest {
        var calls = 0
        val client = NativeEmailRecoveryClient(config, MockEngine { req ->
            calls++
            val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
            assertEquals("recovery", body["kind"]?.jsonPrimitive?.content)
            assertEquals("check", body["op"]?.jsonPrimitive?.content)
            assertEquals("123456", body["code"]?.jsonPrimitive?.content)
            assertEquals("NewPass2026", body["password"]?.jsonPrimitive?.content)
            when (calls) {
                1 -> respond("""{"ok":true}""")
                2 -> respond("""{"ok":false}""")
                3 -> respond("", HttpStatusCode.TooManyRequests)
                else -> respond("not-json", HttpStatusCode.OK)
            }
        })
        try {
            assertEquals(RecoveryResetResult.Confirmed, client.verifyAndReset("student@example.com", "123456", "NewPass2026"))
            assertEquals(RecoveryResetResult.Unconfirmed, client.verifyAndReset("student@example.com", "123456", "NewPass2026"))
            assertEquals(RecoveryResetResult.RateLimited, client.verifyAndReset("student@example.com", "123456", "NewPass2026"))
            assertEquals(RecoveryResetResult.Unavailable, client.verifyAndReset("student@example.com", "123456", "NewPass2026"))
            assertEquals(RecoveryResetResult.InvalidInput, client.verifyAndReset("student@example.com", "123", "NewPass2026"))
            assertEquals(RecoveryResetResult.InvalidInput, client.verifyAndReset("student@example.com", "123456", "weak"))
        } finally { client.close() }
    }

    @Test fun passwordPolicyMatchesUtf8AndComplexityLimits() {
        assertTrue(StudentPasswordPolicy.isAcceptable("Study2026"))
        assertFalse(StudentPasswordPolicy.isAcceptable("Std2026"))
        assertFalse(StudentPasswordPolicy.isAcceptable("OnlyLetters"))
        assertFalse(StudentPasswordPolicy.isAcceptable("12345678"))
        assertTrue(StudentPasswordPolicy.withinByteLimit("a".repeat(71) + "1"))
        assertFalse(StudentPasswordPolicy.withinByteLimit("a".repeat(72) + "1"))
        assertFalse(StudentPasswordPolicy.withinByteLimit("पासवर्ड".repeat(4) + "1"))
    }
}
