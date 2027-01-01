package online.krishansir.shared.auth

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import kotlin.test.*
import kotlin.time.Duration.Companion.hours
import kotlin.time.TimeSource

class StudentProfileContractTest {
    private val id="11111111-1111-4111-8111-111111111111"
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private fun session() = VerifiedStudentSession(id, "token", TimeSource.Monotonic.markNow() + 1.hours)
    private fun row()=Json.parseToJsonElement("""{"user_id":"$id","student_name":"Fixture learner","learner_type":"school","class_level":"10","approval_status":"approved","account_status":"active","deleted_at":null}""").jsonObject
    @Test fun ownActiveProfile() { assertEquals("10",StudentProfileContract.parse(row(),id)?.classLevel) }
    @Test fun allFourCategoryProfilesIsolateFields() {
        val comp = StudentProfileContract.parse(
            Json.parseToJsonElement("""{"user_id":"$id","student_name":"Aspirant","learner_type":"competitive","class_level":"10","school_name":"Legacy","target_exam":"HTET","additional_target_exams":["CTET"],"approval_status":"approved","account_status":"active","deleted_at":null}""").jsonObject,
            id
        )
        assertNotNull(comp)
        assertEquals("competitive", comp.category)
        assertNull(comp.classLevel)
        assertNull(comp.school)
        assertEquals(listOf("HTET", "CTET"), comp.exams)

        val higher = StudentProfileContract.parse(
            Json.parseToJsonElement("""{"user_id":"$id","student_name":"Scholar","learner_type":"higher","course":"B.Ed.","institution_name":"MDU","approval_status":"approved","account_status":"active","deleted_at":null}""").jsonObject,
            id
        )
        assertNotNull(higher)
        assertEquals("B.Ed.", higher.course)
        assertEquals("MDU", higher.institution)
        assertNull(higher.classLevel)

        val general = StudentProfileContract.parse(
            Json.parseToJsonElement("""{"user_id":"$id","student_name":"Reader","learner_type":"general","learning_interest":"Indian Polity","approval_status":"approved","account_status":"active","deleted_at":null}""").jsonObject,
            id
        )
        assertNotNull(general)
        assertEquals("Indian Polity", general.learningInterest)
        assertNull(general.classLevel)
    }
    @Test fun rejectsForeignOrSuspendedProfile() {
        assertNull(StudentProfileContract.parse(row(),"22222222-2222-4222-8222-222222222222"))
        assertNull(StudentProfileContract.parse(JsonObject(row()+("account_status" to JsonPrimitive("suspended"))),id))
    }

    @Test fun saveRegionAndExamsHandleConflictAndActiveTest() = runTest {
        val profile = OwnStudentProfile("Fixture", "competitive", null, null, null, listOf("HTET"), "Haryana", "Hisar", "2026-12-31T00:00:00Z")
        val okClient = StudentProfileClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/rest/v1/rpc/ksol_update_my_region" -> respond("""{"state":"Haryana","district":"Fatehabad"}""")
                "/rest/v1/rpc/ksol_update_my_target_exams" -> respond("""["HTET","CTET"]""")
                else -> error("Unexpected")
            }
        }, session())
        try {
            assertEquals(ProfileEditResult.Saved, okClient.saveRegion(profile, "Haryana", "Fatehabad"))
            assertEquals(ProfileEditResult.Invalid, okClient.saveRegion(profile, "Haryana", "Hisar 125001"))
            assertEquals(ProfileEditResult.Saved, okClient.saveExams(profile, listOf("HTET", "CTET")))
        } finally { okClient.close() }

        val errClient = StudentProfileClient(config, MockEngine { req ->
            when (req.url.encodedPath) {
                "/rest/v1/rpc/ksol_update_my_region" -> respond("""{"code":"40001"}""", HttpStatusCode.Conflict)
                "/rest/v1/rpc/ksol_update_my_target_exams" -> respond("""{"code":"55000"}""", HttpStatusCode.BadRequest)
                else -> error("Unexpected")
            }
        }, session())
        try {
            assertEquals(ProfileEditResult.Conflict, errClient.saveRegion(profile, "Haryana", "Fatehabad"))
            assertEquals(ProfileEditResult.ActiveTest, errClient.saveExams(profile, listOf("CTET")))
        } finally { errClient.close() }
    }
}
