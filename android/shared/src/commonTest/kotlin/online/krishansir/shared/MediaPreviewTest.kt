package online.krishansir.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class MediaPreviewTest {
    @Test fun boundsDecodedPixelsWhenManyCompressedImagesFitTheEntryLimit() {
        val cache = PreviewCache<Long>(maxEntries = 20) { it }
        val fullSize = 1920L * 1920L
        repeat(1000) { index -> cache.put("video-$index", fullSize) }
        repeat(999) { index -> assertNull(cache["video-$index"]) }
        assertEquals(fullSize, cache["video-999"])
    }

    @Test fun replacementReleasesTheOldWeightAndOversizedEntriesAreSkipped() {
        val cache = PreviewCache<Long>(maxEntries = 3, maxPixels = 10L) { it }
        cache.put("a", 9L)
        cache.put("a", 3L)
        cache.put("b", 7L)
        cache.put("oversized", Long.MAX_VALUE)
        cache.put("empty", 0L)
        assertNull(cache["oversized"])
        assertNull(cache["empty"])
        assertEquals(3L, cache["a"])
        assertEquals(7L, cache["b"])
        cache.put("c", 8L)
        assertNull(cache["a"])
        assertNull(cache["b"])
        assertEquals(8L, cache["c"])
    }

    @Test fun sameHashSourcesHaveIndependentPreviewsAndEntryLimitStillApplies() {
        val cache = PreviewCache<String>(maxEntries = 2) { 1L }
        assertEquals("Aa".hashCode(), "BB".hashCode())
        cache.put("Aa", "first")
        cache.put("BB", "second")
        assertEquals("first", cache["Aa"])
        assertEquals("second", cache["BB"])
        cache.put("third", "replacement")
        assertNull(cache["Aa"])
        assertEquals("second", cache["BB"])
    }
}
