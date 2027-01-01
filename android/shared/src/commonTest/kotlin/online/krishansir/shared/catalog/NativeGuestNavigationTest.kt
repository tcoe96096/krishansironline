package online.krishansir.shared.catalog

import online.krishansir.shared.examDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class NativeGuestNavigationTest {
    private val row = """{
        "id":"fixture","category":"History",
        "question":{"en":"Sample question?","hi":"नमूना प्रश्न?"},
        "options":[{"en":"A","hi":"क"},{"en":"B","hi":"ख"},{"en":"C","hi":"ग"},{"en":"D","hi":"घ"}],
        "correct":1,
        "explanation":{"en":"Sample explanation.","hi":"नमूना व्याख्या।"},
        "source":"Public fixture","sourceUrl":"https://example.org/public",
        "exams":["HTET"]
    }"""

    @Test fun decodesBilingualPublicQuestionAndCorrectAnswer() {
        val item = decodeNativeGkSnapshot("[$row]").single()
        assertEquals("fixture", item.id)
        assertEquals("B", item.options[item.correct]["en"])
        assertEquals("ख", item.options[item.correct]["hi"])
        assertEquals(listOf("HTET"), item.exams)
    }

    @Test fun rejectsDuplicateIdsAndEmptySnapshot() {
        assertFailsWith<IllegalArgumentException> { decodeNativeGkSnapshot("[$row,$row]") }
        assertFailsWith<IllegalArgumentException> { decodeNativeGkSnapshot("[]") }
    }

    @Test fun rejectsOutOfRangeAnswerAndMissingTranslation() {
        assertFailsWith<IllegalArgumentException> {
            decodeNativeGkSnapshot("[${row.replace("\"correct\":1", "\"correct\":4")}]")
        }
        assertFailsWith<IllegalArgumentException> {
            decodeNativeGkSnapshot("[${row.replace("\"hi\":\"नमूना प्रश्न?\"", "\"hi\":\"\"")}]")
        }
    }

    @Test fun rejectsNonHttpsSource() {
        assertFailsWith<IllegalArgumentException> {
            decodeNativeGkSnapshot("[${row.replace("https://example.org/public", "http://example.org/public")}]")
        }
    }

    @Test fun validRowsDecodeIndependentlyAndMalformedTypesAreRejected() {
        val second = row.replace("\"id\":\"fixture\"", "\"id\":\"fixture-two\"")
        assertEquals(listOf("fixture", "fixture-two"),
            decodeNativeGkSnapshot("[$row,$second]").map { it.id })
        val wrongType = row.replace("\"correct\":1", "\"correct\":\"1\"")
        val failure = assertFailsWith<IllegalArgumentException> { decodeNativeGkSnapshot("[$wrongType]") }
        assertEquals("Invalid GK correct answer", failure.message)
        val duplicate = assertFailsWith<IllegalArgumentException> { decodeNativeGkSnapshot("[$row,$row]") }
        assertEquals("Duplicate GK IDs", duplicate.message)
    }

    @Test fun websiteExamDirectoryExposesAllExactIds() {
        assertEquals(listOf(
            "htet","ctet","ugc-net-political-science","ugc-net-education","upsc-hpsc",
            "teacher-recruitment","railways","ssc","state-pcs","banking","haryana-cet"
        ), examDirectory.map { it.id })
        assertTrue(examDirectory.all { it.title.isNotBlank() && it.hindi.isNotBlank() })
    }

    @Test fun websiteCurrentAffairsPracticeRoutesAreAvailable() {
        assertEquals(setOf("gk", "one", "mcq", "exam", "notes"), gkStudyModes)
    }
}
