package online.krishansir.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LessonCheckpointTest {
    @Test fun positionsFollowOnlyTheSamePublishedLessonInThisSession() {
        val positions = LessonPositions()
        positions.record("a", "first", 61000)
        positions.record("b", "second", 12000)
        positions.record("a", "first", -1)
        assertEquals(61000, positions.position("a", "first"))
        assertEquals(0, positions.position("a", "replacement"))
        assertEquals(0, LessonPositions().position("a", "first"))
        positions.retainPublished(mapOf("a" to "first", "b" to "replacement"))
        assertEquals(0, positions.position("b", "second"))
        assertEquals(61000, positions.position("a", "first"))
        positions.record("a", "first", 0)
        assertEquals(0, positions.position("a", "first"))
        positions.record("a", "first", 1200)
        positions.retainPublished(emptyMap())
        assertEquals(0, positions.position("a", "first"))
    }

    @Test fun resumeTimeIncludesHoursForLongLessons() {
        assertEquals("0:01", lessonTime(1000))
        assertEquals("59:59", lessonTime(3599999))
        assertEquals("1:02:03", lessonTime(3723000))
    }

    @Test fun keepsValidPosition() {
        assertEquals(62123, lessonCheckpoint(62123L, 90000L))
        assertEquals(1000, lessonCheckpoint(1000L, 10000L))
    }

    @Test fun restartAtBeginningOrEnd() {
        assertEquals(0, lessonCheckpoint(300L, 90000L))
        assertEquals(0, lessonCheckpoint(88500L, 90000L))
        assertEquals(0, lessonCheckpoint(90000L, 90000L))
    }

    @Test fun ignoreUnavailableOrInvalidSamples() {
        assertNull(lessonCheckpoint(-1L, 5000L))
        assertNull(lessonCheckpoint(12000L, 10000L))
        assertNull(lessonCheckpoint(0L, 0L))
        assertNull(lessonCheckpoint(5000L, Long.MAX_VALUE))
    }
}
