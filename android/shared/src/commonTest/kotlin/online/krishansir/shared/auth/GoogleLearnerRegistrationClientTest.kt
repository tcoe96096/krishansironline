package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import io.ktor.http.content.TextContent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import kotlin.test.*

class GoogleLearnerRegistrationClientTest {
    private val id = "11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val nonce = "n".repeat(43)
    private val verifier = "v".repeat(43)
    private val challenge = "c".repeat(43)
    private val allCats = registrationCategories
    private val allExams = registrationDefaultExams.toSet()

    private fun browser() = object : GoogleBrowserHandoff {
        override fun material() = BrowserPkceMaterial(verifier, challenge, nonce)
        override suspend fun authorize(url: String) = GooglePkceFlow.CALLBACK + "?ksol_nonce=$nonce&code=ok-code"
    }

    private fun baseDraft(category: String) = LearnerRegistrationDraft(
        name = "Priya Devi",
        category = category,
        grade = "10",
        roll = "",
        school = "",
        exams = if (category == "competitive") listOf("HTET", "CTET", "Teaching Recruitment") else emptyList(),
        board = "",
        course = if (category == "higher") "M.A. Political Science" else "",
        institution = if (category == "higher") "Kurukshetra University" else "",
        interest = if (category == "general") "Current Affairs & Indian Polity" else "",
        state = "Haryana",
        district = "Fatehabad",
        mobile = "9876543210",
        contactKind = if (category == "school") "guardian" else "adult_self",
        adultAuthorized = true,
        whatsapp = false,
        consent = true
    )

    @Test fun allFourCategoriesMatchExactRpcSchemaWithoutSchoolLeakage() {
        // 1. School student: school & roll optional; board optional; guardian only
        val schoolPayload = assertNotNull(baseDraft("school").payload(allCats, allExams))
        assertEquals("school", schoolPayload["p_category"]?.jsonPrimitive?.content)
        assertEquals("10", schoolPayload["p_class"]?.jsonPrimitive?.content)
        assertEquals(JsonNull, schoolPayload["p_roll"])
        assertEquals(JsonNull, schoolPayload["p_school"])
        assertEquals(JsonNull, schoolPayload["p_course"])
        assertEquals(JsonNull, schoolPayload["p_institution"])
        assertEquals(JsonNull, schoolPayload["p_interest"])
        assertEquals(JsonArray(emptyList()), schoolPayload["p_exams"])
        assertEquals("+919876543210", schoolPayload["p_mobile"]?.jsonPrimitive?.content)
        assertNull(baseDraft("school").copy(contactKind = "adult_self").payload(allCats, allExams))

        // 2. Competitive (including teaching exams): no school fields sent or required!
        val compDraft = baseDraft("competitive").copy(school = "Ignored School", roll = "99", board = "HBSE")
        val compPayload = assertNotNull(compDraft.payload(allCats, allExams))
        assertEquals("competitive", compPayload["p_category"]?.jsonPrimitive?.content)
        assertEquals(JsonNull, compPayload["p_class"])
        assertEquals(JsonNull, compPayload["p_school"])
        assertEquals(JsonNull, compPayload["p_roll"])
        assertEquals(JsonNull, compPayload["p_board"])
        assertEquals(
            JsonArray(listOf("HTET", "CTET", "Teaching Recruitment").map(::JsonPrimitive)),
            compPayload["p_exams"]
        )
        assertEquals("adult_self", compPayload["p_contact_kind"]?.jsonPrimitive?.content)
        // Must have 1..11 distinct allowed exams
        assertNull(baseDraft("competitive").copy(exams = emptyList()).payload(allCats, allExams))
        assertNull(baseDraft("competitive").copy(exams = listOf("HTET", "HTET")).payload(allCats, allExams))
        assertNull(baseDraft("competitive").copy(exams = listOf("UnknownExam")).payload(allCats, allExams))

        // 3. Higher education: course required; no school fields
        val higherPayload = assertNotNull(baseDraft("higher").payload(allCats, allExams))
        assertEquals("higher", higherPayload["p_category"]?.jsonPrimitive?.content)
        assertEquals(JsonNull, higherPayload["p_class"])
        assertEquals(JsonNull, higherPayload["p_school"])
        assertEquals(JsonNull, higherPayload["p_roll"])
        assertEquals("M.A. Political Science", higherPayload["p_course"]?.jsonPrimitive?.content)
        assertEquals("Kurukshetra University", higherPayload["p_institution"]?.jsonPrimitive?.content)
        assertNull(baseDraft("higher").copy(course = "   ").payload(allCats, allExams))

        // 4. General learner: interest optional; no school fields
        val generalPayload = assertNotNull(baseDraft("general").copy(interest = "").payload(allCats, allExams))
        assertEquals("general", generalPayload["p_category"]?.jsonPrimitive?.content)
        assertEquals(JsonNull, generalPayload["p_class"])
        assertEquals(JsonNull, generalPayload["p_school"])
        assertEquals(JsonNull, generalPayload["p_roll"])
        assertEquals(JsonNull, generalPayload["p_course"])
        assertEquals(JsonNull, generalPayload["p_interest"])

        // Exact 17 keys matching ksol_register_google_learner_region
        assertEquals(
            setOf(
                "p_name", "p_category", "p_class", "p_roll", "p_school", "p_exams",
                "p_board", "p_course", "p_institution", "p_interest", "p_consent",
                "p_mobile", "p_contact_kind", "p_whatsapp_consent", "p_adult_authorized",
                "p_state", "p_district"
            ),
            compPayload.keys
        )
    }

    @Test fun districtValidationAndDirectoryCoverage() {
        assertEquals(registrationStates.size, 36)
        for (state in registrationStates) {
            val list = registrationDistricts[state]
            assertNotNull(list, "Missing districts for $state")
            assertTrue(list.isNotEmpty(), "Empty districts for $state")
        }
        assertTrue(isValidRegistrationDistrict("Fatehabad"))
        assertFalse(isValidRegistrationDistrict(""))
        assertFalse(isValidRegistrationDistrict("Hisar 125001"))
        assertFalse(isValidRegistrationDistrict("Street/12"))
        assertFalse(isValidRegistrationDistrict("a@b"))
        assertFalse(isValidRegistrationDistrict("a".repeat(81)))
    }

    @Test fun authorizesLoadsSettingsWithOtherExamAndSubmitsCompetitiveLearner() = runTest {
        var submitted = false
        var submittedBody: JsonObject? = null
        val client = GoogleLearnerRegistrationClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/auth/v1/token" -> respond("""{"access_token":"temp","expires_in":3600}""")
                "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":true}}]}""")
                "/rest/v1/rpc/is_admin" -> respond("false")
                "/rest/v1/student_profiles" -> respond(
                    if (!submitted) "[]"
                    else """[{"user_id":"$id","approval_status":"approved","account_status":"active","deleted_at":null}]"""
                )
                "/rest/v1/rpc/ksol_registration_categories" -> respond(
                    """[{"category":"school","enabled":true},{"category":"competitive","enabled":true},{"category":"higher","enabled":true},{"category":"general","enabled":true}]"""
                )
                "/rest/v1/teacher_exam_master" -> respond(
                    """[{"scope_key":"exam:htet","active":true},{"scope_key":"exam:ctet","active":true},{"scope_key":"exam:teacher-recruitment","active":true}]"""
                )
                "/rest/v1/rpc/ksol_register_google_learner_region" -> {
                    submittedBody = Json.parseToJsonElement((req.body as TextContent).text).jsonObject
                    submitted = true
                    respond("null")
                }
                "/auth/v1/logout" -> respond("", HttpStatusCode.NoContent)
                else -> error("Unexpected request: ${req.url.encodedPath}")
            }
        })
        try {
            assertEquals(GoogleRegistrationAuthResult.Authorized, client.authorizeWithStatus(browser()))
            assertEquals(registrationCategories, client.categories())
            val exams = assertNotNull(client.examTargets())
            assertTrue("Other" in exams)
            assertTrue("HTET" in exams)
            assertTrue("Teaching Recruitment" in exams)
            assertEquals(GoogleRegistrationSubmitResult.Confirmed, client.submitWithStatus(baseDraft("competitive")))
            assertTrue(submitted)
            assertEquals("competitive", submittedBody?.get("p_category")?.jsonPrimitive?.content)
            assertEquals(JsonNull, submittedBody?.get("p_class"))
            assertEquals(JsonNull, submittedBody?.get("p_school"))
            client.clear()
        } finally { client.close() }
    }

    @Test fun rejectsDuplicateStudentAdminUnverifiedAndRateLimits() = runTest {
        val cases = listOf(
            "duplicate" to GoogleRegistrationAuthResult.DuplicateExistingProfile,
            "admin" to GoogleRegistrationAuthResult.AdminOrStaffAccount,
            "unverified" to GoogleRegistrationAuthResult.UnverifiedGoogle,
            "ratelimit" to GoogleRegistrationAuthResult.RateLimited
        )
        for ((scenario, expected) in cases) {
            var revoked = false
            val client = GoogleLearnerRegistrationClient(config, MockEngine { req ->
                when (req.url.encodedPath) {
                    "/auth/v1/token" -> if (scenario == "ratelimit") respond("", HttpStatusCode.TooManyRequests)
                    else respond("""{"access_token":"temp","expires_in":3600}""")
                    "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":${scenario != "unverified"}}}]}""")
                    "/rest/v1/rpc/is_admin" -> respond(if (scenario == "admin") "true" else "false")
                    "/rest/v1/student_profiles" -> respond(if (scenario == "duplicate") """[{"user_id":"$id"}]""" else "[]")
                    "/auth/v1/logout" -> { revoked = true; respond("", HttpStatusCode.NoContent) }
                    else -> error("Unexpected request")
                }
            })
            try {
                assertEquals(expected, client.authorizeWithStatus(browser()))
                if (scenario != "ratelimit") assertTrue(revoked)
            } finally { client.close() }
        }
    }

    @Test fun submitSurfacesDuplicateAndPolicyErrors() = runTest {
        for ((code, expected) in listOf(
            "23505" to GoogleRegistrationSubmitResult.DuplicateAccount,
            "42501" to GoogleRegistrationSubmitResult.DeniedOrIneligible,
            "22023" to GoogleRegistrationSubmitResult.InvalidInput
        )) {
            val client = GoogleLearnerRegistrationClient(config, MockEngine { req ->
                when (req.url.encodedPath) {
                    "/auth/v1/token" -> respond("""{"access_token":"temp","expires_in":3600}""")
                    "/auth/v1/user" -> respond("""{"id":"$id","identities":[{"provider":"google","identity_data":{"email_verified":true}}]}""")
                    "/rest/v1/rpc/is_admin" -> respond("false")
                    "/rest/v1/student_profiles" -> respond("[]")
                    "/rest/v1/rpc/ksol_registration_categories" -> respond("""[{"category":"general","enabled":true}]""")
                    "/rest/v1/teacher_exam_master" -> respond("[]")
                    "/rest/v1/rpc/ksol_register_google_learner_region" -> respond("""{"code":"$code"}""", HttpStatusCode.BadRequest)
                    "/auth/v1/logout" -> respond("", HttpStatusCode.NoContent)
                    else -> error("Unexpected")
                }
            })
            try {
                assertTrue(client.authorize(browser()))
                assertNotNull(client.categories())
                assertNotNull(client.examTargets())
                assertEquals(expected, client.submitWithStatus(baseDraft("general")))
                client.clear()
            } finally { client.close() }
        }
    }
}
