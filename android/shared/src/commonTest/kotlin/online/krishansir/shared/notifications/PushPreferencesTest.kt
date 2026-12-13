package online.krishansir.shared.notifications

import kotlin.test.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.PublicUpdateFeed

class PushPreferencesTest {
    @Test fun backgroundChecksRequireExactlyTheSelectedPublicTopics() {
        val feed = PublicUpdateFeed
        assertEquals(setOf("tests","study","notices"), feed.topics)
        assertFalse(feed.valid(emptySet()))
        assertFalse(feed.valid(setOf("tests","result")))
        for (mask in 1..7) {
            val selected = feed.topics.filterIndexed { index, _ -> (mask and (1 shl index)) != 0 }.toSet()
            assertTrue(feed.complete(selected, selected))
            assertFalse(feed.complete(selected, selected - selected.first()))
            assertFalse(feed.complete(selected, selected + "private"))
        }
    }

    @Test fun partialChecksKeepSuccessfulTopicsAndSkipTimeouts() = runTest {
        val feed = PublicUpdateFeed
        val partial = feed.collectTopics(feed.topics) { topic ->
            when (topic) {
                "tests" -> { delay(20000L); listOf("late") }
                "study" -> listOf("slide")
                else -> error("unavailable")
            }
        }
        assertEquals(mapOf("study" to listOf("slide")), partial)
        assertFalse(feed.complete(feed.topics, partial.keys))
        assertEquals(mapOf("study" to emptyList<String>()),
            feed.collectTopics(setOf("study", "tests")) { if (it == "study") emptyList() else null })
        assertTrue(feed.collectTopics(setOf("private")) { fail("unexpected request") }.isEmpty())
    }

    @Test fun defaultsToNoDelivery() {
        assertFalse(PushPreferences().allows("test"))
        assertFalse(PushPreferences().allows("result"))
    }
    @Test fun individualCategoryAndUnknownDeny() {
        val preferences = PushPreferences(enabled=true,tests=false)
        assertFalse(preferences.allows("test"))
        assertTrue(preferences.allows("material"))
        assertFalse(preferences.allows("unknown"))
    }
}
