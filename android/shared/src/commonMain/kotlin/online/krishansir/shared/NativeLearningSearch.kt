package online.krishansir.shared

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader

private val searchWhitespace = Regex("\\s+")

private data class SearchCatalogSnapshot(
    val tests: List<TestItem>,
    val materials: List<StudyItem>,
    val videos: List<PublishedYouTubeLesson>,
    val incomplete: Boolean
)

/** Match every query token against published catalogue metadata without requiring one field to contain the full phrase. */
internal fun matchesLearningSearch(term: String, vararg values: String): Boolean {
    val tokens = term.trim().split(searchWhitespace).filter { it.isNotBlank() }
    return tokens.isNotEmpty() && tokens.all { token ->
        values.any { value -> value.contains(token, ignoreCase = true) }
    }
}

/**
 * Search only published catalogue data; never load exam answers or private records.
 * The public catalogue is scanned once per mounted search session. Subsequent keystrokes
 * filter that in-memory snapshot instead of repeating public page requests.
 */
@Composable
internal fun NativeLearningSearch(
    query: String,
    catalog: PublicCatalogClient?,
    pages: StudyPageClient?,
    openTest: (String) -> Unit
) {
    val api = catalog
    val hindi = LocalKsolLanguage.current.value == "hi"
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    if (api == null) {
        KsolStatusBanner(
            message = ksolText("Search catalogue unavailable.", "खोज कैटलॉग उपलब्ध नहीं है।"),
            isError = true
        )
        return
    }
    val term = query.trim().take(150)
    var snapshot by remember(api) { mutableStateOf<SearchCatalogSnapshot?>(null) }
    var busy by remember(api) { mutableStateOf(false) }
    var retry by remember(api) { mutableStateOf(0) }
    var active by remember(term) { mutableStateOf<StudyItem?>(null) }
    var filter by remember { mutableStateOf("all") }
    var shown by remember(term, filter) { mutableStateOf(20) }
    var openingVideo by remember { mutableStateOf(false) }
    var videoError by remember { mutableStateOf(false) }

    LaunchedEffect(api, retry) {
        if (snapshot != null) return@LaunchedEffect
        busy = true
        delay(350L)
        val loadedTests = mutableListOf<TestItem>()
        val loadedMaterials = mutableListOf<StudyItem>()
        val loadedVideos = mutableListOf<PublishedYouTubeLesson>()
        var allTests = false
        var allMaterials = false
        var allVideos = false
        // Bound network use and disclose when the complete catalogue could not be scanned.
        for (offset in 0 until 1000 step 50) {
            when (val result = api.tests(offset, 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    loadedTests.addAll(result.items)
                    if (result.items.size < 50) { allTests = true; break }
                }
            }
        }
        for (offset in 0 until 1000 step 50) {
            when (val result = api.study(offset, limit = 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    loadedMaterials.addAll(result.items)
                    if (result.items.size < 50) { allMaterials = true; break }
                }
            }
        }
        for (offset in 0 until 150 step 30) {
            when (val result = api.youtubeLessons(level = null, offset = offset)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    loadedVideos.addAll(result.items)
                    if (result.items.size < 30) { allVideos = true; break }
                }
            }
        }
        snapshot = SearchCatalogSnapshot(
            tests = loadedTests.distinctBy { it.id },
            materials = loadedMaterials.distinctBy { it.id },
            videos = loadedVideos.distinctBy { it.id },
            incomplete = !allTests || !allMaterials || !allVideos
        )
        busy = false
    }

    val current = snapshot
    val tests = remember(current, term) {
        current?.tests.orEmpty().filter { item ->
            matchesLearningSearch(term, item.titleEn, item.titleHi, item.subject, item.classLevel, item.targetExam.orEmpty())
        }
    }
    val materials = remember(current, term) {
        current?.materials.orEmpty().filter { item ->
            matchesLearningSearch(term, item.title, item.subject, item.chapter, item.classLevel)
        }
    }
    val videos = remember(current, term) {
        current?.videos.orEmpty().filter { item ->
            matchesLearningSearch(term, item.title, item.subject, item.chapter, item.level)
        }
    }
    Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        listOf(
            "all" to ksolText("All", "सभी"),
            "tests" to ksolText("Tests", "टेस्ट"),
            "study" to ksolText("Study", "अध्ययन"),
            "videos" to ksolText("Videos", "वीडियो")
        ).forEach { (key, title) ->
            FilterChip(selected = filter == key, onClick = { filter = key }, label = { Text(title) })
        }
    }
    if (busy && current == null) {
        Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            Text(ksolText("Searching published content…", "प्रकाशित सामग्री खोजी जा रही है…"), style = MaterialTheme.typography.bodySmall)
        }
    }
    if (current?.incomplete == true) {
        KsolStatusBanner(
            message = ksolText("Partial results: catalogue limit or connection issue.", "आंशिक परिणाम: सीमा या कनेक्शन समस्या।"),
            isError = true,
            actionLabel = ksolText("Retry", "पुनः प्रयास"),
            onAction = { snapshot = null; retry++ }
        )
    }
    if (videoError) {
        KsolStatusBanner(
            message = ksolText("Video changed or is unavailable. Retry search to refresh.", "वीडियो बदला है या उपलब्ध नहीं है। पुनः खोजें।"),
            isError = true
        )
    }
    val visibleTests = if (filter == "all" || filter == "tests") tests else emptyList()
    val visibleStudy = if (filter == "all" || filter == "study") materials else emptyList()
    val visibleVideos = if (filter == "all" || filter == "videos") videos else emptyList()
    if (current != null && !busy && visibleTests.isEmpty() && visibleStudy.isEmpty() && visibleVideos.isEmpty()) {
        KsolEmptyState(
            title = ksolText("No matching published content.", "खोज से मेल खाती प्रकाशित सामग्री नहीं मिली।"),
            message = ksolText("Try a subject name, class number (e.g. 10), or exam name (e.g. HTET).", "विषय, कक्षा संख्या (जैसे 10) या परीक्षा नाम (जैसे HTET) से खोजें।")
        )
    }
    if (visibleTests.isNotEmpty()) {
        Text(ksolText("Tests", "टेस्ट") + " · ${visibleTests.size}", style = MaterialTheme.typography.titleMedium)
    }
    visibleTests.take(shown).forEach { item ->
        OutlinedCard(onClick = { openTest(item.id) }, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    if (hindi) item.titleHi.ifBlank { item.titleEn } else item.titleEn,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (!hindi && item.titleHi != item.titleEn) {
                    Text(item.titleHi, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Text(
                    "${item.subject} · ${item.totalMarks} ${ksolText("marks", "अंक")} · ${item.durationMinutes} ${ksolText("min", "मिनट")}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
    if (visibleStudy.isNotEmpty()) {
        Text(ksolText("Study materials", "अध्ययन सामग्री") + " · ${visibleStudy.size}", style = MaterialTheme.typography.titleMedium)
    }
    visibleStudy.take(shown).forEach { item ->
        OutlinedCard(onClick = { active = item }, enabled = pages != null, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(item.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    "${ksolText("Class ", "कक्षा ")}${item.classLevel} · ${item.subject} · ${item.chapter}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
    if (visibleVideos.isNotEmpty()) {
        Text(ksolText("Video lessons", "वीडियो पाठ") + " · ${visibleVideos.size}", style = MaterialTheme.typography.titleMedium)
    }
    visibleVideos.take(shown).forEach { lesson ->
        OutlinedCard(
            enabled = !openingVideo,
            onClick = {
                if (!openingVideo) {
                    openingVideo = true; videoError = false
                    scope.launch {
                        try {
                            val confirmed = (api.publishedYouTubeLesson(lesson.id) as? CatalogResult.Loaded<PublishedYouTubeLesson>)
                                ?.items?.singleOrNull()
                            if (confirmed == null || confirmed != lesson) videoError = true
                            else uri.openUri(confirmed.watchUrl)
                        } catch (e: CancellationException) { throw e }
                        catch (_: Exception) { videoError = true }
                        finally { openingVideo = false }
                    }
                }
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(lesson.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    "${ksolText("Class ", "कक्षा ")}${lesson.level} · ${lesson.subject} · ${lesson.chapter}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(ksolText("Watch on YouTube ↗", "YouTube पर देखें ↗"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
    if (visibleTests.size > shown || visibleStudy.size > shown || visibleVideos.size > shown) {
        TextButton(onClick = { shown += 20 }) { Text(ksolText("Show more", "और देखें")) }
    }
    val selected = active
    if (selected != null && pages != null) StudyReader(selected, pages) { active = null }
}
