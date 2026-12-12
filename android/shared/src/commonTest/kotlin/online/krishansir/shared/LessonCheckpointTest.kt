package online.krishansir.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LessonCheckpointTest {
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
