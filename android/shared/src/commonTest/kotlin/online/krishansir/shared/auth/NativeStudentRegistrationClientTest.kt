package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import io.ktor.http.content.TextContent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import kotlin.test.*

class NativeStudentRegistrationClientTest {
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val id = "11111111-1111-4111-8111-111111111111"

    private fun validDraft(
        identifier: String = "Student@Example.com",
        password: String = "Study2026",
        confirm: String = "Study2026",
        pin: String = "125050",
        terms: Boolean = true
    ) = NativeStudentRegistrationDraft(
        studentName = "Aarav Sharma",
        studentClass = "10",
        rollNo = "42",
        schoolName = DEFAULT_KSOL_SCHOOL,
        country = "India",
        state = "Haryana",
        district = "Fatehabad",
        areaType = "village",
        localityName = "Dhanger",
        pinCode = pin,
        identifier = identifier,
        password = password,
        confirmPassword = confirm,
        acceptedTerms = terms
    )

    @Test fun emailSignupMatchesWebsiteMetadataAndRevokesPendingSession() = runTest {
        var sawSignup = false
        var revoked = false
        val client = NativeStudentRegistrationClient(config, MockEngine { req ->
            assertEquals("sb_publishable_fixture", req.headers["apikey"])
            when (req.url.encodedPath) {
                "/auth/v1/signup" -> {
                    sawSignup = true
                    val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
                    assertEquals("student@example.com", body["email"]?.jsonPrimitive?.content)
                    assertEquals("Study2026", body["password"]?.jsonPrimitive?.content)
                    val meta = body["data"]!!.jsonObject
                    assertEquals("student", meta["account_type"]?.jsonPrimitive?.content)
                    assertEquals("email", meta["login_method"]?.jsonPrimitive?.content)
                    assertEquals(JsonNull, meta["mobile_number"])
                    assertEquals("Aarav Sharma", meta["full_name"]?.jsonPrimitive?.content)
                    assertEquals("10", meta["student_class"]?.jsonPrimitive?.content)
                    assertEquals("42", meta["roll_no"]?.jsonPrimitive?.content)
                    assertEquals(DEFAULT_KSOL_SCHOOL, meta["school_name"]?.jsonPrimitive?.content)
                    assertEquals("India", meta["country"]?.jsonPrimitive?.content)
                    assertEquals("Haryana", meta["state"]?.jsonPrimitive?.content)
                    assertEquals("Fatehabad", meta["district"]?.jsonPrimitive?.content)
                    assertEquals("village", meta["area_type"]?.jsonPrimitive?.content)
                    assertEquals("Dhanger", meta["locality_name"]?.jsonPrimitive?.content)
                    assertEquals("125050", meta["pin_code"]?.jsonPrimitive?.content)
                    respond("""{"access_token":"pending-token","user":{"id":"$id","identities":[{"id":"ident-1"}]}}""")
                }
                "/auth/v1/logout" -> {
                    assertEquals("local", req.url.parameters["scope"])
                    assertEquals("Bearer pending-token", req.headers[HttpHeaders.Authorization])
                    revoked = true
                    respond("", HttpStatusCode.NoContent)
                }
                else -> error("Unexpected request: ${req.url.encodedPath}")
            }
        })
        try {
            assertEquals(NativeRegistrationResult.SubmittedPendingApproval, client.register(validDraft()))
            assertTrue(sawSignup)
            assertTrue(revoked)
        } finally { client.close() }
    }

    @Test fun mobileSignupNormalizesToCanonicalAlias() = runTest {
        for (mobile in listOf("9876543210", "+91 98765-43210", "00919876543210")) {
            val client = NativeStudentRegistrationClient(config, MockEngine { req ->
                val body = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
                assertEquals("student.919876543210@login.krishansir.online", body["email"]?.jsonPrimitive?.content)
                val meta = body["data"]!!.jsonObject
                assertEquals("mobile", meta["login_method"]?.jsonPrimitive?.content)
                assertEquals("+919876543210", meta["mobile_number"]?.jsonPrimitive?.content)
                respond("""{"user":{"id":"$id","identities":[{"id":"ident-1"}]}}""")
            })
            try {
                assertEquals(NativeRegistrationResult.SubmittedPendingApproval, client.register(validDraft(identifier = mobile)))
            } finally { client.close() }
        }
    }

    @Test fun duplicateDetectionCoversExplicitAndObfuscatedResponses() = runTest {
        val responses = listOf(
            HttpStatusCode.UnprocessableEntity to """{"error_code":"user_already_exists","msg":"User already registered"}""",
            HttpStatusCode.BadRequest to """{"msg":"Email already registered"}""",
            HttpStatusCode.OK to """{"id":"$id","identities":[]}"""
        )
        for ((status, body) in responses) {
            val client = NativeStudentRegistrationClient(config, MockEngine { respond(body, status) })
            try {
                assertEquals(NativeRegistrationResult.DuplicateAccount, client.register(validDraft()))
            } finally { client.close() }
        }
    }

    @Test fun rateLimitAndPolicyBlockedAreDistinguished() = runTest {
        val rateClient = NativeStudentRegistrationClient(config, MockEngine {
            respond("""{"msg":"rate limit"}""", HttpStatusCode.TooManyRequests)
        })
        try {
            assertEquals(NativeRegistrationResult.RateLimited, rateClient.register(validDraft()))
        } finally { rateClient.close() }

        val disabledClient = NativeStudentRegistrationClient(config, MockEngine {
            respond("""{"error_code":"signup_disabled","msg":"Signups not allowed"}""", HttpStatusCode.Forbidden)
        })
        try {
            assertEquals(NativeRegistrationResult.DisabledOrPolicyBlocked, disabledClient.register(validDraft()))
        } finally { disabledClient.close() }
    }

    @Test fun invalidDraftsFailLocallyWithoutNetwork() = runTest {
        val client = NativeStudentRegistrationClient(config, MockEngine { error("No network allowed") })
        try {
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(password = "short1", confirm = "short1")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(password = "onlyletters", confirm = "onlyletters")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(password = "Study2026", confirm = "Study2027")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(pin = "12345")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(terms = false)))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(identifier = "student.919876543210@login.krishansir.online")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft(identifier = "1234567890")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft().copy(district = "Hisar 125001")))
            assertEquals(NativeRegistrationResult.InvalidInput, client.register(validDraft().copy(studentName = "   ")))
        } finally { client.close() }
    }

    @Test fun networkFailureReturnsUnavailable() = runTest {
        val client = NativeStudentRegistrationClient(config, MockEngine {
            respond("", HttpStatusCode.InternalServerError)
        })
        try {
            assertEquals(NativeRegistrationResult.Unavailable, client.register(validDraft()))
        } finally { client.close() }
    }
}
