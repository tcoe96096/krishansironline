package online.krishansir.shared

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.compose.resources.decodeToImageBitmap

/** UI-thread only. Bound retained pixels as well as the number of decoded images. */
internal class PreviewCache<T : Any>(
    private val maxEntries: Int,
    private val maxPixels: Long = 4L * 1024 * 1024,
    private val pixels: (T) -> Long
) {
    init { require(maxEntries > 0 && maxPixels > 0) }

    private val images = linkedMapOf<String, T>()
    private var used = 0L

    operator fun get(source: String): T? = images[source]

    fun put(source: String, image: T) {
        val size = pixels(image)
        if (size !in 1L..maxPixels) return
        images.remove(source)?.let { used -= pixels(it) }
        while (images.size >= maxEntries || used > maxPixels - size) {
            val first = images.keys.first()
            used -= pixels(images.getValue(first))
            images.remove(first)
        }
        images[source] = image
        used += size
    }
}

@Composable
internal fun rememberPreviewCache(limit: Int, owner: Any? = null): PreviewCache<ImageBitmap> {
    val revision by AppMemoryPressure.revision.collectAsState()
    return remember(limit, owner, revision) {
        PreviewCache<ImageBitmap>(limit) { it.width.toLong() * it.height }
    }
}

/** A changed source must discard the old bitmap even if loading fails or hits the cache. */
@Composable
internal fun previewBitmap(
    cache: PreviewCache<ImageBitmap>,
    source: String?,
    load: suspend () -> ImageBitmap?
): ImageBitmap? {
    if (source == null) return null
    return key(cache, source) {
        val image by produceState<ImageBitmap?>(initialValue = cache[source]) {
            if (value == null) {
                load()?.let { bitmap ->
                    cache.put(source, bitmap)
                    value = bitmap
                }
            }
        }
        image
    }
}

internal suspend fun decodePreview(bytes: ByteArray?): ImageBitmap? {
    if (bytes == null) return null
    return withContext(Dispatchers.Default) {
        try { bytes.decodeToImageBitmap() } catch (_: Exception) { null }
    }
}
