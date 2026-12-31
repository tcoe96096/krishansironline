package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class GoogleLearnerRegistrationClientTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val nonce = "n".repeat(43)
    private val verifier = "v".repeat(43)
    private val challenge = "c".repeat(43)

    private fun browser() = object : GoogleBrowserHandoff {
        override fun material() = BrowserPkceMaterial(verifier, challenge, nonce)
        override suspend fun authorize(url: String) = GooglePkceFlow.CALLBACK + "?ksol_nonce=$nonce&code=ok-code"
    }

    private fun draft(category: String = "school", exams: List<String> = emptyList()) = LearnerRegistrationDraft(
        name = "Priya Devi",
        category = category,
        grade = "10",
        roll = "12",
        school = DEFAULT_KSOL_SCHOOL,
        exams = exams,
        board = "HBSE",
        course = if (category == "higher") "B.A." else "",
        institution = "",
        interest = "",
        state = "Haryana",
        district = "Fatehabad",
        mobile = "9876543210",
        contactKind = "guardian",
        adultAuthorized = true,
        whatsapp = false,
        consent = true
    )

    @Test fun authorizesLoadsSettingsAndSubmitsCanonicalRpc() = runTest {
        var submitted = false
        val client = GoogleLearnerRegistrationClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"temp","expires_in":3600}""")
                "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":true}}]}""")
                "/rest/v1/rpc/is_admin" -> respond("false")
                "/rest/v1/student_profiles" -> respond(
                    if (!submitted) "[]"
                    else """[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]"""
                )
                "/rest/v1/rpc/ksol_registration_categories" -> respond("""[{"category":"school","enabled":true},{"category":"competitive","enabled":true}]""")
                "/rest/v1/teacher_exam_master" -> respond("""[{"scope_key":"exam:htet","active":true}]""")
                "/rest/v1/rpc/ksol_register_google_learner_region" -> { submitted = true; respond("null") }
                "/auth/v1/logout" -> respond("", HttpStatusCode.NoContent)
                else -> error("Unexpected request: ${req.url.encodedPath}")
            }
        })
        try {
            assertTrue(client.authorize(browser()))
            assertEquals(setOf("school", "competitive"), client.categories())
            assertEquals(setOf("HTET"), client.examTargets())
            assertTrue(client.submit(draft()))
            assertTrue(submitted)
            client.clear()
        } finally { client.close() }
    }

    @Test fun rejectsDuplicateStudentAdminOrUnverifiedGoogleAndRevokes() = runTest {
        for (scenario in listOf("duplicate", "admin", "unverified")) {
            var revoked = false
            val client = GoogleLearnerRegistrationClient(config, MockEngine { req ->
                when (req.url.encodedPath) {
                    "/auth/v1/token" -> respond("""{"access_token":"temp","expires_in":3600}""")
                    "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":${scenario != "unverified"}}}]}""")
                    "/rest/v1/rpc/is_admin" -> respond(if (scenario == "admin") "true" else "false")
                    "/rest/v1/student_profiles" -> respond(if (scenario == "duplicate") """[{"user_id":"$id"}]""" else "[]")
                    "/auth/v1/logout" -> { revoked = true; respond("", HttpStatusCode.NoContent) }
                    else -> error("Unexpected request")
                }
            })
            try {
                assertFalse(client.authorize(browser()))
                assertTrue(revoked)
            } finally { client.close() }
        }
    }
}
