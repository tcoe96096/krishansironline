package online.krishansir.shared.auth

import kotlinx.serialization.json.*
import kotlin.test.*

class StudentProfileContractTest {
    private val id="11111111-1111-4111-8111-111111111111"
    private fun row()=Json.parseToJsonElement("""{"user_id":"$id","student_name":"Fixture learner","learner_type":"school","class_level":"10","approval_status":"approved","account_status":"active","deleted_at":null}""").jsonObject
    @Test fun ownActiveProfile() { assertEquals("10",StudentProfileContract.parse(row(),id)?.classLevel) }
    @Test fun rejectsForeignOrSuspendedProfile() {
        assertNull(StudentProfileContract.parse(row(),"22222222-2222-4222-8222-222222222222"))
        assertNull(StudentProfileContract.parse(JsonObject(row()+("account_status" to JsonPrimitive("suspended"))),id))
    }
}
