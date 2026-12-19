package online.krishansir.shared.study

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class StudyPageIndexTest {
    @Test fun acceptsPageNumbersAndReturnsZeroBasedIndex() {
        assertEquals(0, studyPageIndex("1", 1))
        assertEquals(11, studyPageIndex(" १२ ", 12))
        assertEquals(8, studyPageIndex("009", 12))
    }

    @Test fun rejectsInvalidJumps() {
        for (value in listOf("", " ", "0", "-1", "+3", "13", "1.2", "2 3", "१२३", "2147483648", "00000000001")) {
            assertNull(studyPageIndex(value, 12))
        }
        assertNull(studyPageIndex("1", 0))
    }
}
