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
