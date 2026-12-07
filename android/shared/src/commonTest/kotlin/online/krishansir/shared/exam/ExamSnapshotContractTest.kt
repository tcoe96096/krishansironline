package online.krishansir.shared.exam
import kotlinx.serialization.json.*
import kotlin.test.*
class ExamSnapshotContractTest {
    private val sample="""[{"id":"q1","prompt_en":"Question","prompt_hi":"प्रश्न","options_en":["A","B"],"options_hi":["क","ख"]}]"""
    @Test fun preservesOptionOrder() {
        assertEquals(listOf("क","ख"),ExamSnapshotContract.questions(Json.parseToJsonElement(sample).jsonArray,"hi").single().options)
    }
    @Test fun rejectsUnexpectedAnswerKey() {
        val row=Json.parseToJsonElement(sample).jsonArray.single().jsonObject
        assertFails { ExamSnapshotContract.questions(JsonArray(listOf(JsonObject(row+("answer_key" to JsonPrimitive(0))))),"en") }
    }
}
