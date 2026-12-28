package online.krishansir.shared

import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LessonCheckpointTest {
    @Test fun homeRestoresOnlyTheOptedInOwnerAndOpeningVideosDoesNotReadTwice() = runTest {
        val url = "https://krishansir.online/intro.mp4"
        val reads = mutableListOf<String>()
        val store = object : LessonStorage {
            override fun readLessons(owner: String): String {
                reads.add(owner)
                return if (owner == "one") {
                    """{"version":1,"items":[{"id":"intro","url":"$url","ms":26000}]}"""
                } else ""
            }
            override fun writeLessons(owner: String, value: String): Boolean = error("Unexpected write")
        }
        val home = LessonPositions()
        home.connect(store, "one", this)
        assertEquals(Triple("intro", url, 26000), home.lastWatched())
        home.connect(store, "one", this)
        val nextOwner = LessonPositions()
        nextOwner.connect(store, "two", this)
        assertNull(nextOwner.lastWatched())
        assertEquals(listOf("one", "two"), reads)
    }

    @Test fun retryAfterLockedStorageKeepsNewerSessionProgress() = runTest {
        var saved: String? = null
        val store = object : LessonStorage {
            override fun readLessons(owner: String): String? = saved
            override fun writeLessons(owner: String, value: String): Boolean {
                saved = value
                return true
            }
        }
        val url = "https://krishansir.online/lesson.mp4"
        val positions = LessonPositions()
        coroutineScope {
            positions.connect(store, "one", this)
            assertEquals(true, positions.failed)
            assertEquals(false, positions.available)
            positions.record("current", url, 42000)
            assertNull(saved)
            saved = (1..10).joinToString(",", """{"version":1,"items":[""", "]}") {
                """{"id":"lesson$it","url":"$url","ms":12000}"""
            }
            positions.connect(store, "one", this)
            assertEquals(false, positions.failed)
            assertEquals(true, positions.enabled)
            positions.flush()
        }
        val reopened = LessonPositions()
        reopened.connect(store, "one", this)
        assertEquals(42000, reopened.position("current", url))
        assertEquals(12000, reopened.position("lesson10", url))
        assertEquals(0, reopened.position("lesson1", url))
    }

    @Test fun optInRestoresOnlyThisAccountAndClearsOnDisable() = runTest {
        val data = mutableMapOf<String,String>()
        val store = object : LessonStorage {
            override fun readLessons(owner: String) = data[owner].orEmpty()
            override fun writeLessons(owner: String, value: String): Boolean {
                if (value.isEmpty()) data.remove(owner) else data[owner] = value
                return true
            }
        }
        val url = "https://krishansir.online/lesson.mp4"
        coroutineScope {
            val original = LessonPositions()
            original.connect(store, "one", this)
            for (n in 1..11) original.record("lesson$n", url, 61000)
            assertEquals(true, data.isEmpty())
            original.changePersistence(true)
        }
        coroutineScope {
            val other = LessonPositions()
            other.connect(store, "two", this)
            assertEquals(false, other.enabled)
            assertEquals(0, other.position("lesson11", url))
            val restored = LessonPositions()
            restored.connect(store, "one", this)
            assertEquals(true, restored.enabled)
            assertEquals(0, restored.position("lesson1", url))
            assertEquals(61000, restored.position("lesson11", url))
            assertEquals(0, restored.position("lesson11", url + ".mp4"))
            restored.changePersistence(false)
        }
        assertEquals(true, data.isEmpty())
    }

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

    @Test fun lastWatchedAndSavedCountTrackMostRecentCheckpoint() {
        val positions = LessonPositions()
        assertEquals(0, positions.savedCount())
        assertNull(positions.lastWatched())
        positions.record("a", "https://krishansir.online/a.mp4", 15000)
        positions.record("b", "https://krishansir.online/b.mp4", 32000)
        assertEquals(2, positions.savedCount())
        assertEquals(Triple("b", "https://krishansir.online/b.mp4", 32000), positions.lastWatched())
        positions.record("a", "https://krishansir.online/a.mp4", 20000)
        assertEquals(Triple("a", "https://krishansir.online/a.mp4", 20000), positions.lastWatched())
        positions.record("a", "https://krishansir.online/a.mp4", 0)
        assertEquals(1, positions.savedCount())
        assertEquals(Triple("b", "https://krishansir.online/b.mp4", 32000), positions.lastWatched())
    }
}
