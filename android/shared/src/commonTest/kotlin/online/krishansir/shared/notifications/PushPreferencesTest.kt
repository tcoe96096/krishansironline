package online.krishansir.shared.notifications

import kotlin.test.*
import online.krishansir.shared.FeedCheck
import online.krishansir.shared.catalog.NewsIndex
import online.krishansir.shared.catalog.NewsMonth
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.PublicUpdateFeed

class PushPreferencesTest {
    @Test fun backgroundChecksRequireExactlyTheSelectedPublicTopics() {
        val feed = PublicUpdateFeed
        assertEquals(setOf("tests","study","notices"), feed.defaultTopics)
        assertEquals(feed.defaultTopics + "current_affairs", feed.topics)
        assertFalse(feed.valid(emptySet()))
        assertFalse(feed.valid(setOf("tests","result")))
        for (mask in 1..15) {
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

    @Test fun newsOnlyAlertsOnGrowthOrNewMonth() {
        val feed = PublicUpdateFeed
        val index = NewsIndex("2026-12-13", "2025-12-13", listOf(NewsMonth("2026-11", 90), NewsMonth("2026-12", 9)))
        val marker = assertNotNull(feed.newsMarker(index))
        assertFalse(feed.newsAdvanced(marker, ""))
        assertEquals(marker, feed.newsMarker(index.copy(asOf = "2026-12-14")))
        assertFalse(feed.newsAdvanced(marker, marker))
        assertFalse(feed.newsAdvanced(marker, "2026-12:00010"))
        assertTrue(feed.newsAdvanced("2026-12:00010", marker))
        assertTrue(feed.newsAdvanced("2027-01:00001", marker))
    }

    @Test fun manualCheckShowsOnlyRequestedPublicStatusAndValidArchiveCounts() {
        val selected = setOf("study", "tests", "current_affairs")
        val feed = mapOf("study" to emptyList(), "notices" to listOf("ignored"),
            "current_affairs" to listOf("2026-12:00009"))
        val summary = PublicUpdateFeed.checkSummary(selected, feed)
        assertEquals(selected, summary.keys)
        assertEquals(FeedCheck.Connected, summary["study"])
        assertEquals(FeedCheck.Unavailable, summary["tests"])
        assertEquals(FeedCheck.Archive("2026-12", 9), summary["current_affairs"])
        for (bad in listOf("2026-13:00001", "2026-12:00000", "2026-12:20001", "not a marker")) {
            assertEquals(FeedCheck.Unavailable, PublicUpdateFeed.checkSummary(selected,
                mapOf("current_affairs" to listOf(bad)))["current_affairs"])
        }
        assertTrue(PublicUpdateFeed.checkSummary(setOf("result"), feed).isEmpty())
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
