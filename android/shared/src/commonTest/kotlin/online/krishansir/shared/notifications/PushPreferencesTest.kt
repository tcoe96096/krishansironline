package online.krishansir.shared.notifications

import kotlin.test.*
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
