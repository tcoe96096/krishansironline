package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import io.ktor.http.content.TextContent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import kotlin.test.*
import kotlin.time.Duration.Companion.hours
import kotlin.time.TimeSource

class ChangePasswordClientTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private fun session() = VerifiedStudentSession(id, "session-token", TimeSource.Monotonic.markNow() + 1.hours)

    @Test fun changePasswordReauthenticatesUpdatesAndRevokesTempToken() = runTest {
        var sawUpdate = false
        var sawRevoke = false
        val client = StudentAuthClient(config, MockEngine { req ->
            when {
                req.url.encodedPath == "/auth/v1/user" && req.method == HttpMethod.Get -> {
                    respond("""{"id":"$id","email":"student@example.com","identities":[{"provider":"email"}]}""")
                }
                req.url.encodedPath == "/auth/v1/token" && req.url.parameters["grant_type"] == "password" -> {
                    val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
                    assertEquals("student@example.com", body["email"]?.jsonPrimitive?.content)
                    assertEquals("OldPass123", body["password"]?.jsonPrimitive?.content)
                    respond("""{"access_token":"reauth-token","expires_in":3600,"user":{"id":"$id"}}""")
                }
                req.url.encodedPath == "/auth/v1/user" && req.method == HttpMethod.Put -> {
                    assertEquals("Bearer reauth-token", req.headers[HttpHeaders.Authorization])
                    val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
                    assertEquals("NewPass456", body["password"]?.jsonPrimitive?.content)
                    sawUpdate = true
                    respond("""{"id":"$id"}""")
                }
                req.url.encodedPath == "/auth/v1/logout" -> {
                    assertEquals("Bearer reauth-token", req.headers[HttpHeaders.Authorization])
                    sawRevoke = true
                    respond("", HttpStatusCode.NoContent)
                }
                else -> error("Unexpected request: ${req.method} ${req.url.encodedPath}")
            }
        })
        try {
            assertEquals(ChangePasswordResult.Updated, client.changePassword(session(), "OldPass123", "NewPass456"))
            assertTrue(sawUpdate)
            assertTrue(sawRevoke)
        } finally { client.close() }
    }

    @Test fun changePasswordHandlesWrongCurrentPasswordAndGoogleOnly() = runTest {
        val wrongClient = StudentAuthClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/user" -> respond("""{"id":"$id","email":"student@example.com","identities":[{"provider":"email"}]}""")
                "/auth/v1/token" -> respond("""{"error":"invalid_grant"}""", HttpStatusCode.BadRequest)
                else -> error("Unexpected request")
            }
        })
        try {
            assertEquals(ChangePasswordResult.WrongCurrentPassword, wrongClient.changePassword(session(), "Wrong123", "NewPass456"))
        } finally { wrongClient.close() }

        val googleClient = StudentAuthClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/user" -> respond("""{"id":"$id","email":"g@example.com","identities":[{"provider":"google","identity_data":{"email_verified":true}}]}""")
                else -> error("Unexpected password call for Google-only account")
            }
        })
        try {
            assertEquals(ChangePasswordResult.GoogleManagedAccount, googleClient.changePassword(session(), "OldPass123", "NewPass456"))
        } finally { googleClient.close() }
    }

    @Test fun changePasswordRejectsInvalidSameOrExpiredAndRateLimited() = runTest {
        val localClient = StudentAuthClient(config, MockEngine { error("No network allowed") })
        try {
            val expired = session().apply { invalidate() }
            assertEquals(ChangePasswordResult.SessionExpired, localClient.changePassword(expired, "OldPass123", "NewPass456"))
            assertEquals(ChangePasswordResult.SameAsCurrent, localClient.changePassword(session(), "Same1234", "Same1234"))
            assertEquals(ChangePasswordResult.InvalidInput, localClient.changePassword(session(), "OldPass123", "weak"))
        } finally { localClient.close() }

        val rateClient = StudentAuthClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/user" -> respond("""{"id":"$id","email":"student@example.com","identities":[{"provider":"email"}]}""")
                "/auth/v1/token" -> respond("", HttpStatusCode.TooManyRequests)
                else -> error("Unexpected request")
            }
        })
        try {
            assertEquals(ChangePasswordResult.RateLimited, rateClient.changePassword(session(), "OldPass123", "NewPass456"))
        } finally { rateClient.close() }
    }
}
