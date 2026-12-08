package online.krishansir.shared

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader
import org.jetbrains.compose.resources.decodeToImageBitmap
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

/** Reject unexpectedly large JPEG dimensions before passing bytes to the image decoder. */
internal fun boundedPosterJpeg(bytes: ByteArray): Boolean {
    if (bytes.size !in 4..135000 || (bytes[0].toInt() and 255) != 255 || (bytes[1].toInt() and 255) != 216) return false
    fun u(i: Int) = bytes[i].toInt() and 255
    fun word(i: Int) = u(i)*256 + u(i+1)
    var pos = 2
    while (pos + 3 < bytes.size) {
        if (u(pos++) != 255) return false
        while (pos < bytes.size && u(pos) == 255) pos++
        if (pos + 2 >= bytes.size) return false
        val marker = u(pos++)
        if (marker == 217 || marker == 218) return false
        val len = word(pos)
        if (len < 2 || pos + len > bytes.size) return false
        if (marker in setOf(192,193,194)) {
            if (len < 8) return false
            val h = word(pos+3)
            val w = word(pos+5)
            return w in 1..1920 && h in 1..1920 && w.toLong()*h <= 3686400L
        }
        pos += len
    }
    return false
}

@OptIn(ExperimentalEncodingApi::class)
private fun decodePoster(item: HomePoster): ImageBitmap? = runCatching {
    val bytes = Base64.decode(item.image.substringAfter(','))
    if (boundedPosterJpeg(bytes)) bytes.decodeToImageBitmap() else null
}.getOrNull()

@Composable
internal fun HomeShowcase(catalog: PublicCatalogClient?, pages: StudyPageClient?, openStudy: () -> Unit, openNews: () -> Unit) {
    if (catalog == null) {
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md)) {
                Text("Website highlights", style = MaterialTheme.typography.titleMedium)
                Text("Published posters, study covers and news will appear when the approved live runtime is connected.",
                    style = MaterialTheme.typography.bodySmall)
            }
        }
        return
    }
    var posterFeed by remember(catalog) { mutableStateOf<HomePosterFeed?>(null) }
    var materials by remember(catalog) { mutableStateOf<List<StudyItem>?>(null) }
    var headlines by remember(catalog) { mutableStateOf<List<HomeHeadline>?>(null) }
    var refresh by remember { mutableStateOf(0) }
    LaunchedEffect(catalog, refresh) {
        while(true) {
            posterFeed = catalog.homePosters()
            delay(60000)
        }
    }
    LaunchedEffect(catalog, refresh) {
        while(true) {
            materials = when(val result = catalog.study()) {
                is CatalogResult.Loaded -> result.items.take(4)
                else -> null
            }
            delay(60000)
        }
    }
    LaunchedEffect(catalog, refresh) {
        while(true) {
            headlines = catalog.homeHeadlines()
            delay(60000)
        }
    }
    val uri = LocalUriHandler.current
    var linkFailed by remember { mutableStateOf(false) }
    val feed = posterFeed
    if (feed != null && feed.posters.isNotEmpty()) {
        val items = feed.posters
        key(items.map { it.id }) {
            ShowcasePager("Latest posters", items.size, feed.seconds, feed.autoPlay, 1920f/900f) { i ->
                val item = items[i]
                val image = remember(item.image) { decodePoster(item) }
                if(image != null) Image(image, item.title, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                else Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Poster preview unavailable") }
                item.href?.let { href ->
                    TextButton(onClick = { linkFailed = runCatching { uri.openUri(href) }.isFailure }, modifier = Modifier.align(Alignment.BottomEnd)) {
                        Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.small) {
                            Text("Open", modifier = Modifier.padding(8.dp))
                        }
                    }
                }
            }
        }
    }
    var activeStudy by remember { mutableStateOf<StudyItem?>(null) }
    val study = materials.orEmpty()
    val selectedStudy = activeStudy?.let { selected -> study.firstOrNull { it.id == selected.id } }
    if (selectedStudy != null && pages != null) StudyReader(selectedStudy, pages) { activeStudy = null }
    if (study.isNotEmpty() && pages != null) {
        key(study.map { it.id }) {
            ShowcasePager("Latest study material", study.size, 7, true, 16f/9f) { i ->
                val item = study[i]
                var image by remember(item.id, pages) { mutableStateOf<ImageBitmap?>(null) }
                var finished by remember(item.id, pages) { mutableStateOf(false) }
                LaunchedEffect(item, pages) {
                    image = pages.page(item, 1)?.let { runCatching { it.decodeToImageBitmap() }.getOrNull() }
                    finished = true
                }
                if (image != null) Image(image!!, item.title, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                else Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.Center) {
                    Text(item.title + if (finished) " · Cover unavailable" else " · Loading cover")
                }
                TextButton(onClick = { activeStudy = item }, modifier = Modifier.align(Alignment.BottomEnd)) {
                    Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.small) {
                        Text("Full view", modifier = Modifier.padding(8.dp))
                    }
                }
            }
        }
    }
    TextButton(onClick = openStudy) { Text("All study materials") }
    val news = headlines.orEmpty()
    if (news.isNotEmpty()) {
        key(news.map { it.id }) {
            ShowcasePager("Latest news", news.size, 7, true, 16f/9f) { i ->
                val item = news[i]
                Column(Modifier.fillMaxSize().padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    Text(item.date + " · " + item.source, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary, maxLines = 2)
                    Text(item.title, style = MaterialTheme.typography.titleMedium, maxLines = 4)
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = openNews) { Text("Current affairs") }
                }
            }
        }
    }
    if (feed == null || materials == null || headlines == null) {
        TextButton(onClick = { refresh++ }) { Text("Refresh website highlights") }
    }
    if (linkFailed) Text("Could not open website link.", color = MaterialTheme.colorScheme.error)
    // The website has optional chapter videos, not a currently verified published homepage video.
    // The library is reachable without introducing an empty or autoplaying player.
    OutlinedCard(onClick = {
        linkFailed = runCatching { uri.openUri("https://krishansir.online/study-materials/") }.isFailure
    }, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(KsolSpace.md), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Video lessons", style = MaterialTheme.typography.titleMedium)
                Text("Open website learning resources", style = MaterialTheme.typography.bodySmall)
            }
            Text("›", style = MaterialTheme.typography.titleLarge)
        }
    }
}

@Composable
private fun ShowcasePager(title: String, count: Int, seconds: Int, autoPlay: Boolean, ratio: Float,
    content: @Composable BoxScope.(Int) -> Unit) {
    val pager = rememberPagerState(pageCount = { count })
    val scope = rememberCoroutineScope()
    // Explicit opt-in to rotation, so reduced-motion preferences are not overridden.
    var playing by remember { mutableStateOf(false) }
    LaunchedEffect(playing, count, seconds) {
        while(playing && count > 1) {
            delay(seconds * 1000L)
            if (!pager.isScrollInProgress) pager.scrollToPage((pager.currentPage+1)%count)
        }
    }
    Text(title, style = MaterialTheme.typography.titleLarge)
    OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxWidth().aspectRatio(ratio)) { i ->
            Box(Modifier.fillMaxSize(), content = { content(i) })
        }
        if(count > 1) Row(Modifier.fillMaxWidth().padding(horizontal = KsolSpace.sm),
            horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = { scope.launch { pager.scrollToPage((pager.currentPage+count-1)%count) } }) { Text("Prev") }
            Text("${pager.currentPage+1}/$count", style = MaterialTheme.typography.labelMedium)
            if(autoPlay) TextButton(onClick = { playing = !playing }) { Text(if(playing) "Pause" else "Play") }
            TextButton(onClick = { scope.launch { pager.scrollToPage((pager.currentPage+1)%count) } }) { Text("Next") }
        }
    }
}
