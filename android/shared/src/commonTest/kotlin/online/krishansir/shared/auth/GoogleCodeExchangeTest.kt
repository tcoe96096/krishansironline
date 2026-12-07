package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class GoogleCodeExchangeTest {
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val id = "11111111-1111-4111-8111-111111111111"
    private fun request(target: GoogleAccountTarget): GooglePkceFlow.Exchange {
        val flow = GooglePkceFlow(config)
        val nonce = "n".repeat(43)
        flow.begin("v".repeat(43), "c".repeat(43), nonce, target)
        return checkNotNull(flow.accept(GooglePkceFlow.CALLBACK + "?ksol_nonce=$nonce&code=fixture"))
    }

    @Test fun studentMustHaveVerifiedGoogleAndActiveProfile() = runTest {
        for (verified in listOf(true, false)) {
            var revoked = false
            var profileCalls = 0
            val client = GoogleCodeExchangeClient(config, MockEngine { req ->
                when (req.url.encodedPath) {
                    "/auth/v1/token" -> {
                        assertEquals("pkce", req.url.parameters["grant_type"])
                        respond("""{"access_token":"fixture","expires_in":3600}""")
                    }
                    "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":$verified}}]}""")
                    "/rest/v1/student_profiles" -> {
                        profileCalls++
                        respond("""[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]""")
                    }
                    "/auth/v1/logout" -> { revoked = true; respond("", HttpStatusCode.NoContent) }
                    else -> error("Unexpected request")
                }
            })
            try {
                val result = client.exchange(request(GoogleAccountTarget.Student))
                if (verified) {
                    assertIs<GoogleExchangeResult.Student>(result)
                    assertEquals(1, profileCalls)
                    assertFalse(revoked)
                } else {
                    assertIs<GoogleExchangeResult.Denied>(result)
                    assertEquals(0, profileCalls)
                    assertTrue(revoked)
                }
            } finally { client.close() }
        }
    }

    @Test fun teacherCannotUseStudentProfileAsAuthorization() = runTest {
        var revoked = false
        val client = GoogleCodeExchangeClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"fixture","expires_in":3600}""")
                "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":true}}]}""")
                "/rest/v1/rpc/teacher_v2_snapshot" -> respond("null")
                "/auth/v1/logout" -> { revoked = true; respond("", HttpStatusCode.NoContent) }
                else -> error("Unexpected request")
            }
        })
        try {
            assertIs<GoogleExchangeResult.Denied>(client.exchange(request(GoogleAccountTarget.Teacher)))
            assertTrue(revoked)
        } finally { client.close() }
    }
}
