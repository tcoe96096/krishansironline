package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class StudentAuthClientTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val auth = """{"access_token":"fixture-token","expires_in":3600,"user":{"id":"$id","user_metadata":{"account_type":"teacher"}}}"""
    private fun row(status: String = "active", approval: String = "approved", owner: String = id) =
        """[{"user_id":"$owner","approval_status":"$approval","account_status":"$status","deleted_at":null}]"""

    @Test fun approvedOwnProfileRequiredRegardlessOfMetadata() = runTest {
        val engine = MockEngine { request ->
            assertEquals("fixture.supabase.co", request.url.host)
            assertEquals("sb_publishable_fixture", request.headers["apikey"])
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    assertEquals("password", request.url.parameters["grant_type"])
                    respond(auth)
                }
                "/rest/v1/student_profiles" -> {
                    assertEquals("Bearer fixture-token", request.headers[HttpHeaders.Authorization])
                    assertEquals("eq.$id", request.url.parameters["user_id"])
                    respond(row())
                }
                else -> error("Unexpected request")
            }
        }
        val client = StudentAuthClient(config, engine)
        try { assertIs<StudentSignInResult.Verified>(client.signIn("9876543210", "fixture")) }
        finally { client.close() }
    }

    @Test fun rejectedProfilesRevokeLocalSession() = runTest {
        for (profile in listOf("[]", row("suspended"), row(approval = "pending"),
            row(owner = "another-user"), row().replace("null", "\"deleted\""), row().replace(",\"deleted_at\":null", ""))) {
            var revoked = false
            val engine = MockEngine { request ->
                when (request.url.encodedPath) {
                    "/auth/v1/token" -> respond(auth)
                    "/rest/v1/student_profiles" -> respond(profile)
                    "/auth/v1/logout" -> {
                        assertEquals("local", request.url.parameters["scope"])
                        revoked = true
                        respond("", HttpStatusCode.NoContent)
                    }
                    else -> error("Unexpected request")
                }
            }
            val client = StudentAuthClient(config, engine)
            try {
                assertIs<StudentSignInResult.Rejected>(client.signIn("9876543210", "fixture"))
                assertTrue(revoked)
            } finally { client.close() }
        }
    }

    @Test fun invalidConfigurationAndInputAreBlocked() = runTest {
        assertFailsWith<IllegalArgumentException> { MobileAuthConfig("http://fixture.supabase.co", "sb_publishable_fixture") }
        assertFailsWith<IllegalArgumentException> { MobileAuthConfig("https://fixture.supabase.co", "sb_secret_fixture") }
        val client = StudentAuthClient(config, MockEngine { error("No network allowed") })
        try { assertIs<StudentSignInResult.InvalidInput>(client.signIn("1234", "fixture")) }
        finally { client.close() }
    }
}
