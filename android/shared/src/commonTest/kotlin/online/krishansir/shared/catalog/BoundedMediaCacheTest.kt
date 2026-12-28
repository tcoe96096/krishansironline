package online.krishansir.shared.catalog

import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertNull

class BoundedMediaCacheTest {
    @Test fun evictsOldestEntryWhenMaxEntriesExceeded() = runTest {
        val cache = BoundedMediaCache(maxBytes = 100, maxEntries = 2)
        cache.put("a", byteArrayOf(1, 2))
        cache.put("b", byteArrayOf(3, 4))
        // Access "a" to promote it ahead of "b"
        assertContentEquals(byteArrayOf(1, 2), cache.get("a"))
        cache.put("c", byteArrayOf(5, 6))
        assertNull(cache.get("b"))
        assertContentEquals(byteArrayOf(1, 2), cache.get("a"))
        assertContentEquals(byteArrayOf(5, 6), cache.get("c"))
        assertEquals(2, cache.size())
    }

    @Test fun evictsEntriesWhenMaxBytesExceededAndIgnoresOversized() = runTest {
        val cache = BoundedMediaCache(maxBytes = 10, maxEntries = 5)
        cache.put("first", ByteArray(6) { 1 })
        cache.put("second", ByteArray(6) { 2 })
        assertNull(cache.get("first"))
        assertEquals(6, cache.bytesUsed())
        cache.put("huge", ByteArray(11) { 3 })
        assertNull(cache.get("huge"))
        assertEquals(6, cache.bytesUsed())
        cache.clear()
        assertEquals(0, cache.size())
        assertEquals(0, cache.bytesUsed())
    }

    @Test fun returnsDefensiveCopiesOfCachedBytes() = runTest {
        val cache = BoundedMediaCache(maxBytes = 32, maxEntries = 2)
        val source = byteArrayOf(9, 8, 7)
        cache.put("item", source)
        source[0] = 0
        val retrieved = assertNotNullBytes(cache.get("item"))
        assertContentEquals(byteArrayOf(9, 8, 7), retrieved)
        retrieved[1] = 0
        assertContentEquals(byteArrayOf(9, 8, 7), cache.get("item"))
    }

    @Test fun overwritingExistingKeyUpdatesBytesUsedAndPromotesEntry() = runTest {
        val cache = BoundedMediaCache(maxBytes = 10, maxEntries = 2)
        cache.put("a", ByteArray(4) { 1 })
        cache.put("b", ByteArray(4) { 2 })
        cache.put("a", ByteArray(6) { 3 })
        assertEquals(10, cache.bytesUsed())
        assertEquals(2, cache.size())
        cache.put("c", ByteArray(4) { 4 })
        assertNull(cache.get("b"))
        assertContentEquals(ByteArray(6) { 3 }, cache.get("a"))
        assertContentEquals(ByteArray(4) { 4 }, cache.get("c"))
        assertEquals(10, cache.bytesUsed())
    }

    @Test fun timedCacheEntryRespectsPositiveAndZeroTtl() {
        val entry = TimedCacheEntry.of("fresh")
        kotlin.test.assertTrue(entry.isFresh(60_000L))
        kotlin.test.assertFalse(entry.isFresh(0L))
    }

    private fun assertNotNullBytes(value: ByteArray?): ByteArray =
        checkNotNull(value) { "Expected cached bytes" }
}
