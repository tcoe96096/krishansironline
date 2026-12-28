package online.krishansir.shared.catalog

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/**
 * Bounded in-memory LRU cache for verified public media bytes (posters, thumbnails, editorial photos).
 * Pure Kotlin for Android & iOS parity; never persists data to disk and never stores private records.
 */
internal class BoundedMediaCache(
    private val maxBytes: Int,
    private val maxEntries: Int
) {
    init {
        require(maxBytes > 0 && maxEntries > 0)
    }

    private val lock = Mutex()
    private val entries = linkedMapOf<String, ByteArray>()
    private var totalBytes = 0

    suspend fun get(key: String): ByteArray? = lock.withLock {
        val bytes = entries.remove(key) ?: return@withLock null
        entries[key] = bytes
        bytes.copyOf()
    }

    suspend fun put(key: String, bytes: ByteArray) = lock.withLock {
        if (bytes.isEmpty() || bytes.size > maxBytes) return@withLock
        entries.remove(key)?.let { totalBytes -= it.size }
        while (entries.isNotEmpty() && (totalBytes > maxBytes - bytes.size || entries.size >= maxEntries)) {
            val oldest = entries.keys.first()
            totalBytes -= entries.remove(oldest)?.size ?: 0
        }
        entries[key] = bytes.copyOf()
        totalBytes += bytes.size
    }

    suspend fun clear() = lock.withLock {
        entries.clear()
        totalBytes = 0
    }

    suspend fun size(): Int = lock.withLock { entries.size }
    suspend fun bytesUsed(): Int = lock.withLock { totalBytes }
}

/** In-memory TTL wrapper for read-only public catalogue responses. */
internal data class TimedCacheEntry<T>(val mark: TimeMark, val value: T) {
    fun isFresh(maxAgeMillis: Long): Boolean = mark.elapsedNow().inWholeMilliseconds < maxAgeMillis

    companion object {
        fun <T> of(value: T): TimedCacheEntry<T> = TimedCacheEntry(TimeSource.Monotonic.markNow(), value)
    }
}
