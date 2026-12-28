package online.krishansir.shared

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import online.krishansir.shared.catalog.CatalogResult
import online.krishansir.shared.catalog.PublicCatalogClient
import online.krishansir.shared.catalog.PublishedYouTubeLesson
import org.jetbrains.compose.resources.decodeToImageBitmap

/** The original in-app MP4 player is retained; YouTube plays only by explicit external action. */
@Composable
internal fun NativeMediaLibrary(catalog: PublicCatalogClient?, positions: LessonPositions, retryRead: () -> Unit) {
    var youtube by remember { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
        FilterChip(!youtube, { youtube = false }, label = { Text(ksolText("Video lessons", "वीडियो पाठ")) })
        FilterChip(youtube, { youtube = true }, label = { Text("YouTube") })
    }
    if (youtube) PublishedYouTubeLibrary(catalog)
    else NativeVideoLibrary(positions, retryRead)
}

@Composable
private fun PublishedYouTubeLibrary(catalog: PublicCatalogClient?) {
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    var level by remember { mutableStateOf<String?>(null) }
    var offset by remember { mutableStateOf(0) }
    var reload by remember { mutableStateOf(0) }
    var rows by remember { mutableStateOf<List<PublishedYouTubeLesson>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var failure by remember { mutableStateOf(false) }
    var more by remember { mutableStateOf(false) }
    var opening by remember { mutableStateOf(false) }
    var openError by remember { mutableStateOf(false) }
    var classMenu by remember { mutableStateOf(false) }
    val memoryRevision by AppMemoryPressure.revision.collectAsState()
    val thumbBitmaps = remember(catalog, memoryRevision) { mutableStateMapOf<String, ImageBitmap>() }
    LaunchedEffect(catalog, level, offset, reload) {
        loading = true; failure = false; openError = false; rows = emptyList(); more = false
        when (val result = catalog?.youtubeLessons(level, offset)) {
            is CatalogResult.Loaded -> { rows = result.items; more = rows.size == 30 }
            else -> failure = true
        }
        loading = false
    }
    KsolSectionHeader(
        title = ksolText("Published YouTube lessons", "प्रकाशित YouTube पाठ")
    )
    Text(
        ksolText(
            "Lesson details and thumbnails are loaded here. Watch opens the official YouTube app or website. No automatic playback or download.",
            "यहाँ केवल पाठ की जानकारी और थंबनेल लोड होते हैं। देखने पर आधिकारिक YouTube ऐप या वेबसाइट खुलेगी। स्वतः प्लेबैक या डाउनलोड नहीं।"
        ),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
    Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
        Box {
            OutlinedButton(onClick = { classMenu = true }, enabled = !opening) {
                Text(level?.let { ksolText("Class $it", "कक्षा $it") } ?: ksolText("All classes", "सभी कक्षाएँ"))
            }
            DropdownMenu(expanded = classMenu, onDismissRequest = { classMenu = false }) {
                (listOf<String?>(null) + (6..12).map { it.toString() }).forEach { value ->
                    DropdownMenuItem(
                        text = { Text(value?.let { ksolText("Class $it", "कक्षा $it") } ?: ksolText("All classes", "सभी कक्षाएँ")) },
                        onClick = { classMenu = false; level = value; offset = 0 }
                    )
                }
            }
        }
        TextButton(onClick = { reload++ }, enabled = !loading && !opening) { Text(ksolText("Refresh", "रिफ्रेश")) }
    }
    if (loading) CircularProgressIndicator()
    else if (failure) {
        KsolStatusBanner(
            message = ksolText("Published lesson catalogue unavailable. Retry.", "प्रकाशित पाठ सूची उपलब्ध नहीं। पुनः प्रयास करें।"),
            isError = true,
            actionLabel = ksolText("Retry", "पुनः प्रयास"),
            onAction = { reload++ }
        )
    } else {
        if (rows.isEmpty()) {
            KsolEmptyState(
                title = ksolText("No published videos on this page.", "इस पृष्ठ पर प्रकाशित वीडियो नहीं हैं।")
            )
        }
        rows.forEach { lesson ->
            val watchLabel = ksolText("Watch on YouTube", "YouTube पर देखें")
            val openLesson: () -> Unit = {
                if (!opening) {
                    opening = true; openError = false
                    scope.launch {
                        try {
                            val confirmed = (catalog?.publishedYouTubeLesson(lesson.id) as? CatalogResult.Loaded<PublishedYouTubeLesson>)
                                ?.items?.singleOrNull()
                            if (confirmed == null || confirmed != lesson) openError = true
                            else uri.openUri(confirmed.watchUrl)
                        } catch (e: CancellationException) { throw e }
                        catch (_: Exception) { openError = true }
                        finally { opening = false }
                    }
                }
            }
            val thumb by produceState<ImageBitmap?>(thumbBitmaps[lesson.youtubeId], lesson.youtubeId, catalog, thumbBitmaps) {
                if (thumbBitmaps[lesson.youtubeId] == null && catalog != null) {
                    val bytes = catalog.youtubeThumbnail(lesson.youtubeId)
                    if (bytes != null) {
                        val bmp = withContext(Dispatchers.Default) {
                            runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                        }
                        if (bmp != null) {
                            while (thumbBitmaps.size >= 24) {
                                val oldest = thumbBitmaps.keys.firstOrNull() ?: break
                                thumbBitmaps.remove(oldest)
                            }
                            thumbBitmaps[lesson.youtubeId] = bmp
                            value = bmp
                        }
                    }
                }
            }
            OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium) {
                Column {
                    Box(
                        Modifier.fillMaxWidth().aspectRatio(16f / 9f)
                            .background(MaterialTheme.colorScheme.surfaceVariant)
                            .clickable(enabled = !opening, role = Role.Button, onClickLabel = watchLabel, onClick = openLesson),
                        contentAlignment = Alignment.Center
                    ) {
                        val image = thumb
                        if (image != null) {
                            Image(image, lesson.title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        } else {
                            Box(
                                Modifier.fillMaxSize().background(
                                    Brush.linearGradient(listOf(KsolBrand.scrimBrandMid, KsolBrand.scrimBrandEnd))
                                )
                            )
                        }
                        KsolPlayBadge(size = 48.dp, contentDescription = watchLabel)
                        Surface(
                            color = Color(0xCC1A1227),
                            contentColor = Color.White,
                            shape = MaterialTheme.shapes.extraSmall,
                            modifier = Modifier.align(Alignment.TopStart).padding(KsolSpace.sm)
                        ) {
                            Text(
                                ksolText("Class ", "कक्षा ") + lesson.level,
                                style = MaterialTheme.typography.labelSmall,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                    Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(lesson.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${lesson.subject} · ${lesson.chapter}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        TextButton(enabled = !opening, onClick = openLesson) { Text(watchLabel + " ↗") }
                    }
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            OutlinedButton(enabled = offset > 0 && !opening, onClick = { offset = (offset - 30).coerceAtLeast(0) }) {
                Text(ksolText("Previous", "पिछला"))
            }
            OutlinedButton(enabled = more && offset < 99970 && !opening, onClick = { offset += 30 }) {
                Text(ksolText("Next", "अगला"))
            }
        }
    }
    if (openError) {
        KsolStatusBanner(
            message = ksolText("Video changed or is unavailable. Refresh before retrying.", "वीडियो बदला है या उपलब्ध नहीं है। पहले रिफ्रेश करें।"),
            isError = true
        )
    }
}
