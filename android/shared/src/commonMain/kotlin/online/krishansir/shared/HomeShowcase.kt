package online.krishansir.shared

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader
import org.jetbrains.compose.resources.decodeToImageBitmap
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi
import kotlin.time.TimeSource

/** Reject unexpectedly large JPEG dimensions before passing bytes to the image decoder. */
internal fun boundedPosterJpeg(bytes: ByteArray, maxBytes: Int = 135000): Boolean {
    if (bytes.size !in 4..maxBytes || (bytes[0].toInt() and 255) != 255 || (bytes[1].toInt() and 255) != 216) return false
    fun u(i: Int) = bytes[i].toInt() and 255
    fun word(i: Int) = u(i) * 256 + u(i + 1)
    var pos = 2
    while (pos + 3 < bytes.size) {
        if (u(pos++) != 255) return false
        while (pos < bytes.size && u(pos) == 255) pos++
        if (pos + 2 >= bytes.size) return false
        val marker = u(pos++)
        if (marker == 217 || marker == 218) return false
        val len = word(pos)
        if (len < 2 || pos + len > bytes.size) return false
        if (marker in setOf(192, 193, 194)) {
            if (len < 8) return false
            val h = word(pos + 3)
            val w = word(pos + 5)
            return w in 1..1920 && h in 1..1920 && w.toLong() * h <= 3686400L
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
internal fun HomeShowcase(
    catalog: PublicCatalogClient?,
    pages: StudyPageClient?,
    openStudy: () -> Unit,
    openNews: () -> Unit,
    newsArchive: CurrentAffairsClient? = null
) {
    if (catalog == null) {
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                Text(ksolText("Website highlights", "वेबसाइट मुख्य आकर्षण"), style = MaterialTheme.typography.titleMedium)
                Text(
                    ksolText(
                        "Published posters, study covers and news will appear when the approved live runtime is connected.",
                        "लाइव कनेक्शन उपलब्ध होने पर प्रकाशित पोस्टर, अध्ययन कवर और समाचार यहाँ दिखेंगे।"
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        return
    }
    var materials by remember(catalog) { mutableStateOf<List<StudyItem>?>(null) }
    val initialSaved = remember(newsArchive) { newsArchive?.savedHeadlineSnapshot()?.rows?.takeIf { it.isNotEmpty() } }
    var headlines by remember(catalog, newsArchive) { mutableStateOf<List<HomeHeadline>?>(initialSaved) }
    var refresh by remember { mutableStateOf(0) }
    var headlinesStale by remember(catalog, newsArchive) { mutableStateOf(initialSaved != null) }
    var lastHeadlineSuccess by remember(catalog) { mutableStateOf<kotlin.time.TimeMark?>(null) }
    LaunchedEffect(catalog, refresh) {
        while (true) {
            materials = when (val result = catalog.study(limit = 4)) {
                is CatalogResult.Loaded -> result.items.take(4)
                else -> null
            }
            delay(60000L)
        }
    }
    LaunchedEffect(catalog, newsArchive, refresh) {
        while (true) {
            val snapshot = newsArchive?.headlineSnapshot()
            val fresh = if (snapshot == null) catalog.homeHeadlines() else snapshot.rows.takeUnless { snapshot.saved }
            if (fresh != null) {
                headlines = fresh
                headlinesStale = false
                lastHeadlineSuccess = TimeSource.Monotonic.markNow()
            } else {
                val recent = lastHeadlineSuccess?.elapsedNow()?.inWholeSeconds?.let { it < 600 } == true
                if (!recent) headlines = snapshot?.rows?.takeIf { it.isNotEmpty() }
                headlinesStale = headlines != null
            }
            delay(if (headlinesStale || headlines == null) 30000L else 60000L)
        }
    }
    var activeStudy by remember { mutableStateOf<StudyItem?>(null) }
    val study = materials.orEmpty()
    val selectedStudy = activeStudy?.let { selected -> study.firstOrNull { it.id == selected.id } }
    if (selectedStudy != null && pages != null) StudyReader(selectedStudy, pages) { activeStudy = null }
    if (study.isNotEmpty() && pages != null) {
        key(study.map { it.id }) {
            ShowcasePager(
                title = ksolText("Latest study material", "नवीनतम अध्ययन सामग्री"),
                count = study.size,
                seconds = 7,
                autoPlay = true,
                ratio = 16f / 9f,
                actionLabel = ksolText("View all ›", "सभी देखें ›"),
                onAction = openStudy
            ) { i ->
                val item = study[i]
                var image by remember(item.id, pages) { mutableStateOf<ImageBitmap?>(null) }
                var finished by remember(item.id, pages) { mutableStateOf(false) }
                LaunchedEffect(item, pages) {
                    val bytes = pages.page(item, 1)
                    image = if (bytes == null) null else withContext(Dispatchers.Default) {
                        runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                    }
                    finished = true
                }
                if (image != null) Image(image!!, item.title, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                else Box(Modifier.fillMaxSize().padding(KsolSpace.lg), contentAlignment = Alignment.Center) {
                    Text(
                        item.title + if (finished) ksolText(" · Cover unavailable", " · कवर उपलब्ध नहीं") else ksolText(" · Loading cover", " · कवर लोड हो रहा है"),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                TextButton(
                    onClick = { activeStudy = item },
                    modifier = Modifier.align(Alignment.BottomEnd).padding(KsolSpace.xs)
                ) {
                    Surface(color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f), shape = MaterialTheme.shapes.small) {
                        Text(ksolText("Full view", "पूरा देखें"), modifier = Modifier.padding(horizontal = KsolSpace.sm, vertical = 6.dp))
                    }
                }
            }
        }
    } else {
        TextButton(onClick = openStudy) { Text(ksolText("All study materials", "सभी अध्ययन सामग्री")) }
    }
    var selectedNews by remember { mutableStateOf<HomeHeadline?>(null) }
    selectedNews?.let { headline ->
        HeadlineDetail(headline, newsArchive, close = { selectedNews = null }, openArchive = { selectedNews = null; openNews() })
    }
    val news = headlines.orEmpty()
    if (news.isNotEmpty()) {
        if (headlinesStale) {
            KsolStatusBanner(
                message = ksolText(
                    "Saved headlines · live refresh unavailable. Check each date.",
                    "सुरक्षित सुर्खियाँ · लाइव अपडेट उपलब्ध नहीं। प्रत्येक तारीख देखें।"
                )
            )
        }
        key(news.map { it.id }) {
            HomeNewsPager(news, catalog, headlinesStale, selectedNews != null, openAll = openNews) { selectedNews = it }
        }
    }
    if (materials == null || headlines == null || headlinesStale) {
        TextButton(onClick = {
            catalog.invalidateCache()
            newsArchive?.invalidateCache()
            refresh++
        }) {
            Text(ksolText("Refresh website highlights", "वेबसाइट अपडेट रिफ्रेश करें"))
        }
    }
}

/** Website homepage notices synced with global app language; never keep expired cached notices after failed refresh. */
@Composable
internal fun HomeAnnouncements(catalog: PublicCatalogClient?, openLearningLink: (String) -> Boolean) {
    if (catalog == null) return
    val hindi = LocalKsolLanguage.current.value == "hi"
    var notices by remember(catalog) { mutableStateOf<List<HomeNotice>>(emptyList()) }
    var selectedId by remember(catalog) { mutableStateOf<String?>(null) }
    var showAll by remember { mutableStateOf(false) }
    LaunchedEffect(catalog) {
        while (true) {
            notices = when (val result = catalog.homeNotices()) {
                is CatalogResult.Loaded -> result.items
                CatalogResult.Unavailable -> emptyList()
            }
            delay(60000L)
        }
    }
    val selected = notices.firstOrNull { it.id == selectedId }
    if (selected != null) {
        var linkFailed by remember(selected.id) { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { selectedId = null },
            title = { Text(if (hindi) selected.titleHi else selected.title) },
            text = {
                Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                    Text(if (hindi) selected.detailsHi else selected.details)
                    if (linkFailed) {
                        Text(
                            ksolText("This resource is not available inside the app yet.", "लिंक अभी ऐप में उपलब्ध नहीं है।"),
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                }
            },
            confirmButton = {
                val link = selected.link
                if (link != null) TextButton(onClick = {
                    if (openLearningLink(link)) selectedId = null else linkFailed = true
                }) { Text(ksolText("Open resource", "संसाधन देखें")) }
            },
            dismissButton = { TextButton(onClick = { selectedId = null }) { Text(ksolText("Close", "बंद करें")) } }
        )
    }
    if (notices.isEmpty()) return
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
            KsolSectionHeader(
                title = ksolText("Announcements & Notices", "सूचनाएँ एवं घोषणाएँ"),
                actionLabel = if (notices.size > 4) {
                    if (showAll) ksolText("Show less", "कम देखें") else ksolText("View all", "सभी देखें")
                } else null,
                onAction = if (notices.size > 4) { { showAll = !showAll } } else null
            )
            val visible = if (showAll) notices else notices.take(4)
            visible.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Column(
                    Modifier.fillMaxWidth()
                        .clickable(role = Role.Button, onClickLabel = ksolText("Read notice", "सूचना पढ़ें")) { selectedId = item.id }
                        .padding(vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        item.category + if (item.pinned) ksolText(" · Featured", " · प्रमुख") else "",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        if (hindi) item.titleHi else item.title,
                        style = MaterialTheme.typography.titleSmall,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis
                    )
                    val details = if (hindi) item.detailsHi else item.details
                    if (details.isNotBlank()) {
                        Text(details, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

/** Four most recently updated published tests, refreshed while the home screen is visible. */
@Composable
internal fun HomeLatestTests(catalog: PublicCatalogClient?, openTests: () -> Unit, openTest: (String) -> Unit) {
    if (catalog == null) return
    val hindi = LocalKsolLanguage.current.value == "hi"
    var tests by remember(catalog) { mutableStateOf<List<TestItem>>(emptyList()) }
    var stale by remember(catalog) { mutableStateOf(false) }
    var lastSuccess by remember(catalog) { mutableStateOf<kotlin.time.TimeMark?>(null) }
    LaunchedEffect(catalog) {
        while (true) {
            when (val result = catalog.tests(limit = 4)) {
                is CatalogResult.Loaded -> {
                    tests = result.items
                    stale = false
                    lastSuccess = TimeSource.Monotonic.markNow()
                }
                CatalogResult.Unavailable -> {
                    if (lastSuccess?.elapsedNow()?.inWholeSeconds?.let { it >= 600 } != false) {
                        tests = emptyList()
                    }
                    stale = true
                }
            }
            delay(60000L)
        }
    }
    if (tests.isEmpty()) return
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            KsolSectionHeader(
                title = ksolText("Latest test updates", "नवीनतम टेस्ट अपडेट"),
                actionLabel = ksolText("View all", "सभी देखें"),
                onAction = openTests
            )
            if (stale) {
                Text(
                    ksolText("Last fetched tests · refresh unavailable", "अंतिम लोड किए गए टेस्ट · रिफ्रेश उपलब्ध नहीं"),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            tests.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        if (hindi) item.titleHi.ifBlank { item.titleEn } else item.titleEn,
                        style = MaterialTheme.typography.titleSmall,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    val category = if (item.audience == "school") {
                        ksolText("Class ", "कक्षा ") + item.classLevel
                    } else item.targetExam.orEmpty()
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "$category · ${item.durationMinutes} ${ksolText("min", "मिनट")} · ${item.totalMarks} ${ksolText("marks", "अंक")}",
                            Modifier.weight(1f),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        TextButton(onClick = { openTest(item.id) }) { Text(ksolText("Start test", "टेस्ट शुरू करें")) }
                    }
                }
            }
        }
    }
}

/** Dedicated tall news frame with cached editorial photos and direct archive navigation. */
@Composable
private fun HomeNewsPager(
    news: List<HomeHeadline>,
    catalog: PublicCatalogClient,
    stale: Boolean,
    reading: Boolean,
    openAll: () -> Unit,
    openNews: (HomeHeadline) -> Unit
) {
    if (news.isEmpty()) return
    val newsLanguage by LocalKsolLanguage.current
    val pager = rememberPagerState(pageCount = { news.size })
    val scope = rememberCoroutineScope()
    var playing by remember { mutableStateOf(true) }
    val memoryRevision by AppMemoryPressure.revision.collectAsState()
    val decodedPhotos = remember(catalog, memoryRevision, stale) { mutableStateMapOf<String, ImageBitmap>() }
    LaunchedEffect(playing, news.size, stale, reading) {
        while (playing && !stale && !reading && news.size > 1) {
            delay(7000L)
            if (!pager.isScrollInProgress) {
                val next = (pager.currentPage + 1) % news.size
                if (next == 0) pager.scrollToPage(0) else pager.animateScrollToPage(next)
            }
        }
    }
    KsolSectionHeader(
        title = ksolText("Latest news", "ताज़ा खबरें"),
        trailing = if (news.size > 1) {
            {
                TextButton(onClick = { playing = !playing }, enabled = !stale) {
                    Text(
                        if (playing) ksolText("Pause", "रोकें") else ksolText("Play", "चलाएँ"),
                        style = MaterialTheme.typography.labelMedium
                    )
                }
            }
        } else null,
        actionLabel = ksolText("View all ›", "सभी देखें ›"),
        onAction = openAll
    )
    OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
        Box(Modifier.fillMaxWidth().aspectRatio(5f / 4f).background(MaterialTheme.colorScheme.surfaceVariant)) {
            HorizontalPager(state = pager, modifier = Modifier.fillMaxSize()) { index ->
                val item = news[index]
                val cacheKey = "${item.id}|${item.imageUrl.orEmpty()}"
                val image by produceState<ImageBitmap?>(decodedPhotos[cacheKey], cacheKey, catalog, stale, decodedPhotos) {
                    if (!stale && decodedPhotos[cacheKey] == null) {
                        val bytes = catalog.headlinePhoto(item)
                        if (bytes != null) {
                            val bmp = withContext(Dispatchers.Default) {
                                runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                            }
                            if (bmp != null) {
                                while (decodedPhotos.size >= 10) {
                                    val oldest = decodedPhotos.keys.firstOrNull() ?: break
                                    decodedPhotos.remove(oldest)
                                }
                                decodedPhotos[cacheKey] = bmp
                                value = bmp
                            }
                        }
                    }
                }
                val readHeadlineLabel = ksolText("Read this headline", "यह खबर पढ़ें")
                Box(
                    Modifier.fillMaxSize()
                        .clickable(role = Role.Button, onClickLabel = readHeadlineLabel, onClick = { openNews(item) })
                ) {
                    val photo = image
                    if (photo != null) {
                        Image(photo, item.localizedTitle(newsLanguage), Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    }
                    val shade = if (photo != null) {
                        listOf(Color.Transparent, KsolBrand.scrimMid, KsolBrand.scrimEnd)
                    } else {
                        listOf(Color.Transparent, KsolBrand.scrimBrandMid, KsolBrand.scrimBrandEnd)
                    }
                    Column(
                        Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                            .background(Brush.verticalGradient(shade))
                            .padding(start = KsolSpace.md, end = KsolSpace.md, top = 32.dp, bottom = 38.dp),
                        verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)
                    ) {
                        Text(
                            listOf(item.date, item.source).filter { it.isNotBlank() }.joinToString(" · "),
                            color = KsolBrand.accentPeach,
                            style = MaterialTheme.typography.labelSmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            item.localizedTitle(newsLanguage),
                            color = Color.White,
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 4,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            ksolText("Read more ›", "पूरा पढ़ें ›"),
                            color = KsolBrand.accentPeach,
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                }
            }
            if (news.size > 1) {
                Row(
                    Modifier.align(Alignment.BottomCenter).widthIn(max = 360.dp).fillMaxWidth().padding(bottom = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    news.indices.forEach { index ->
                        val selected = pager.currentPage == index
                        val dotLabel = ksolText("News slide ${index + 1}", "समाचार स्लाइड ${index + 1}")
                        Box(
                            Modifier.weight(1f).height(32.dp)
                                .clickable(role = Role.Button, onClickLabel = dotLabel) {
                                    scope.launch { pager.animateScrollToPage(index) }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                Modifier.size(if (selected) 9.dp else 6.dp).clip(CircleShape)
                                    .background(if (selected) KsolBrand.dotActive else KsolBrand.dotInactive)
                            )
                        }
                    }
                }
            }
        }
    }
}

/** Read the tapped story by its exact archive identity, never a guessed article. */
@Composable
private fun HeadlineDetail(headline: HomeHeadline, api: CurrentAffairsClient?, close: () -> Unit, openArchive: () -> Unit) {
    var article by remember(headline.id, headline.date) { mutableStateOf<NewsArticle?>(null) }
    var loading by remember(headline.id, headline.date) { mutableStateOf(true) }
    var retry by remember { mutableStateOf(0) }
    val preferred by LocalKsolLanguage.current
    var language by remember(headline.id) { mutableStateOf(preferred) }
    LaunchedEffect(headline.id, headline.date, api, retry) {
        loading = true
        article = null
        if (api != null) {
            val index = api.index()
            val month = headline.date.take(7)
            if (index != null && index.months.any { it.month == month }) {
                val result = api.month(index, month)
                if (result is CatalogResult.Loaded) {
                    article = result.items.singleOrNull { it.id == headline.id && it.date == headline.date }
                }
            }
        }
        loading = false
    }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column(
                Modifier.fillMaxSize().safeDrawingPadding().padding(KsolSpace.lg),
                verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
            ) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(ksolText("Current affairs", "समसामयिकी"), style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                    TextButton(onClick = close) { Text(ksolText("Close", "बंद करें")) }
                }
                val story = article
                if (story != null) Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    FilterChip(language == "en", { language = "en" }, label = { Text("English") }, enabled = "en" in story.titles)
                    FilterChip(language == "hi", { language = "hi" }, label = { Text("हिंदी") }, enabled = "hi" in story.titles)
                }
                Column(
                    Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                ) {
                    Text(
                        listOf(headline.date, headline.source).filter { it.isNotBlank() }.joinToString(" · "),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Text(
                        story?.titles?.get(language) ?: story?.titles?.values?.firstOrNull() ?: headline.localizedTitle(language),
                        style = MaterialTheme.typography.headlineSmall
                    )
                    if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
                    else if (story != null) {
                        Text(story.category, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        Text(
                            story.summaries[language] ?: story.summaries.values.firstOrNull().orEmpty(),
                            style = MaterialTheme.typography.bodyLarge
                        )
                        Text(
                            if (story.automatic) ksolText("Automated digest", "स्वचालित सारांश") else ksolText("Reviewed archive", "समीक्षित संग्रह"),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        Text(ksolText("The full summary is unavailable.", "पूरा सारांश उपलब्ध नहीं है।"))
                        TextButton(onClick = { api?.invalidateCache(); retry++ }) { Text(ksolText("Retry", "पुनः प्रयास")) }
                    }
                }
                OutlinedButton(onClick = openArchive, modifier = Modifier.fillMaxWidth()) {
                    Text(ksolText("All current affairs", "सभी समसामयिकी"))
                }
            }
        }
    }
}

@Composable
private fun ShowcasePager(
    title: String,
    count: Int,
    seconds: Int,
    autoPlay: Boolean,
    ratio: Float,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    content: @Composable BoxScope.(Int) -> Unit
) {
    val pager = rememberPagerState(pageCount = { count })
    val scope = rememberCoroutineScope()
    // Explicit opt-in to rotation, so reduced-motion preferences are not overridden.
    var playing by remember { mutableStateOf(false) }
    LaunchedEffect(playing, count, seconds) {
        while (playing && count > 1) {
            delay(seconds * 1000L)
            if (!pager.isScrollInProgress) pager.scrollToPage((pager.currentPage + 1) % count)
        }
    }
    KsolSectionHeader(title = title, actionLabel = actionLabel, onAction = onAction)
    OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxWidth().aspectRatio(ratio)) { i ->
            Box(Modifier.fillMaxSize(), content = { content(i) })
        }
        if (count > 1) Row(
            Modifier.fillMaxWidth().padding(horizontal = KsolSpace.sm),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TextButton(onClick = { scope.launch { pager.scrollToPage((pager.currentPage + count - 1) % count) } }) {
                Text(ksolText("Prev", "पिछला"))
            }
            Text("${pager.currentPage + 1}/$count", style = MaterialTheme.typography.labelMedium)
            if (autoPlay) TextButton(onClick = { playing = !playing }) {
                Text(if (playing) ksolText("Pause", "रोकें") else ksolText("Play", "चलाएँ"))
            }
            TextButton(onClick = { scope.launch { pager.scrollToPage((pager.currentPage + 1) % count) } }) {
                Text(ksolText("Next", "अगला"))
            }
        }
    }
}

/**
 * Full-width, first content block. Same published poster data, original 32:15 aspect ratio,
 * no cropping or automatic zoom, controls placed cleanly below artwork, and zoomable fullscreen viewer.
 */
@Composable
internal fun WebsiteTopPoster(catalog: PublicCatalogClient?, openLearningLink: (String) -> Boolean) {
    if (catalog == null) {
        Text(
            ksolText("Website poster connection unavailable", "वेबसाइट पोस्टर कनेक्शन उपलब्ध नहीं है"),
            modifier = Modifier.padding(horizontal = KsolSpace.md, vertical = KsolSpace.sm),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        return
    }
    var feed by remember(catalog) { mutableStateOf<HomePosterFeed?>(null) }
    var loaded by remember(catalog) { mutableStateOf(false) }
    var stale by remember(catalog) { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    val memoryRevision by AppMemoryPressure.revision.collectAsState()
    val bitmapCache = remember(catalog, memoryRevision) { mutableStateMapOf<String, ImageBitmap>() }
    LaunchedEffect(catalog, retry) {
        while (true) {
            val latest = catalog.homePosters()
            if (latest != null) {
                feed = latest
                stale = false
            } else if (feed != null) {
                stale = true
            }
            loaded = true
            delay(60000L)
        }
    }
    val published = feed
    if (published == null) {
        Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
            Box(Modifier.fillMaxWidth().aspectRatio(1920f / 900f), contentAlignment = Alignment.Center) {
                if (!loaded) CircularProgressIndicator()
                else TextButton(onClick = { catalog.invalidateCache(); retry++ }) {
                    Text(ksolText("Retry loading website posters", "वेबसाइट पोस्टर फिर लोड करें"))
                }
            }
        }
        return
    }
    val items = published.posters
    if (items.isEmpty()) return
    key(items.map { it.id }) {
        val pager = rememberPagerState(pageCount = { items.size })
        val scope = rememberCoroutineScope()
        var playing by remember(published.autoPlay) { mutableStateOf(published.autoPlay) }
        var expanded by remember { mutableStateOf(false) }
        LaunchedEffect(playing, expanded, published.seconds, items.size) {
            while (playing && !expanded && items.size > 1) {
                delay(published.seconds * 1000L)
                if (!pager.isScrollInProgress) pager.animateScrollToPage((pager.currentPage + 1) % items.size)
            }
        }
        val currentIndex = pager.currentPage.coerceIn(0, items.lastIndex)
        val currentItem = items[currentIndex]
        OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
            HorizontalPager(
                state = pager,
                modifier = Modifier.fillMaxWidth().aspectRatio(1920f / 900f)
                    .background(MaterialTheme.colorScheme.surfaceVariant)
            ) { i ->
                val item = items[i]
                val cacheKey = "${item.id}:${item.image.length}:${item.image.hashCode()}"
                val decoded by produceState<ImageBitmap?>(bitmapCache[cacheKey], cacheKey, bitmapCache) {
                    if (bitmapCache[cacheKey] == null) {
                        val bmp = withContext(Dispatchers.Default) { decodePoster(item) }
                        if (bmp != null) {
                            while (bitmapCache.size >= 9) {
                                val oldest = bitmapCache.keys.firstOrNull() ?: break
                                bitmapCache.remove(oldest)
                            }
                            bitmapCache[cacheKey] = bmp
                            value = bmp
                        }
                    }
                }
                val enlargeLabel = ksolText("Full view", "पूरा पोस्टर")
                Box(
                    Modifier.fillMaxSize().clickable(role = Role.Button, onClickLabel = enlargeLabel) {
                        scope.launch { pager.scrollToPage(i); expanded = true }
                    },
                    contentAlignment = Alignment.Center
                ) {
                    val image = decoded
                    if (image != null) Image(image, item.title, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                    else Text(item.title, modifier = Modifier.padding(KsolSpace.md), maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            Column(Modifier.fillMaxWidth().padding(horizontal = KsolSpace.sm, vertical = KsolSpace.xs)) {
                if (currentItem.title.isNotBlank()) {
                    Text(
                        currentItem.title,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = KsolSpace.xs)
                    )
                }
                Row(
                    Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    if (items.size > 1) {
                        TextButton(
                            onClick = { scope.launch { pager.animateScrollToPage((pager.currentPage + items.size - 1) % items.size) } },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                        ) { Text(ksolText("Prev", "पिछला")) }
                        Row(
                            Modifier.weight(1f),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            items.indices.forEach { idx ->
                                val active = idx == currentIndex
                                val dotLabel = ksolText("Poster slide ${idx + 1}", "पोस्टर स्लाइड ${idx + 1}")
                                Box(
                                    Modifier.sizeIn(minWidth = 18.dp, minHeight = 32.dp)
                                        .clickable(role = Role.Button, onClickLabel = dotLabel) {
                                            scope.launch { pager.animateScrollToPage(idx) }
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Box(
                                        Modifier.size(if (active) 8.dp else 6.dp).clip(CircleShape)
                                            .background(if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant)
                                    )
                                }
                            }
                            Spacer(Modifier.width(4.dp))
                            Text("${currentIndex + 1}/${items.size}", style = MaterialTheme.typography.labelSmall)
                        }
                        TextButton(
                            onClick = { playing = !playing },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                        ) { Text(if (playing) ksolText("Pause", "रोकें") else ksolText("Play", "चलाएँ")) }
                        TextButton(
                            onClick = { scope.launch { pager.animateScrollToPage((pager.currentPage + 1) % items.size) } },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                        ) { Text(ksolText("Next", "अगला")) }
                    } else {
                        Text("1/1", Modifier.weight(1f).padding(horizontal = KsolSpace.xs), style = MaterialTheme.typography.labelSmall)
                    }
                    TextButton(
                        onClick = { expanded = true },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                    ) { Text(ksolText("Full", "पूरा")) }
                }
                if (stale) {
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = KsolSpace.xs),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            ksolText("Showing last loaded poster · refresh unavailable", "अंतिम पोस्टर दिखाया जा रहा है · रिफ्रेश उपलब्ध नहीं"),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = { catalog.invalidateCache(); retry++ }) {
                            Text(ksolText("Retry", "फिर कोशिश"), style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
        if (expanded) {
            PosterFullscreenDialog(
                items = items,
                initialPage = currentIndex,
                bitmapCache = bitmapCache,
                openLearningLink = openLearningLink,
                onDismiss = { expanded = false }
            )
        }
    }
}

/** Swipeable fullscreen poster viewer with zoom/pan controls and localized learning link action. */
@Composable
private fun PosterFullscreenDialog(
    items: List<HomePoster>,
    initialPage: Int,
    bitmapCache: MutableMap<String, ImageBitmap>,
    openLearningLink: (String) -> Boolean,
    onDismiss: () -> Unit
) {
    val dialogPager = rememberPagerState(initialPage = initialPage.coerceIn(0, items.lastIndex), pageCount = { items.size })
    var zoom by remember { mutableStateOf(1f) }
    var pan by remember { mutableStateOf(Offset.Zero) }
    var viewport by remember { mutableStateOf(IntSize.Zero) }
    var linkFailed by remember(dialogPager.currentPage) { mutableStateOf(false) }
    LaunchedEffect(dialogPager.currentPage) {
        zoom = 1f
        pan = Offset.Zero
    }
    fun clampPan(offset: Offset, scale: Float): Offset {
        val maxX = viewport.width * (scale - 1f) / 2f
        val maxY = viewport.height * (scale - 1f) / 2f
        return Offset(offset.x.coerceIn(-maxX, maxX), offset.y.coerceIn(-maxY, maxY))
    }
    val activeItem = items[dialogPager.currentPage.coerceIn(0, items.lastIndex)]
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column(
                Modifier.fillMaxSize().safeDrawingPadding().padding(KsolSpace.md),
                verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
            ) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    Column(Modifier.weight(1f)) {
                        Text(activeItem.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (items.size > 1) {
                            Text("${dialogPager.currentPage + 1}/${items.size}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    TextButton(onClick = onDismiss) { Text(ksolText("Close", "बंद करें")) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
                    val zoomOutLabel = ksolText("Zoom out", "छोटा करें")
                    val zoomInLabel = ksolText("Zoom in", "बड़ा करें")
                    OutlinedButton(
                        enabled = zoom > 1f,
                        onClick = { zoom = (zoom - 0.5f).coerceAtLeast(1f); pan = clampPan(pan, zoom) },
                        modifier = Modifier.semantics { contentDescription = zoomOutLabel }
                    ) { Text("−") }
                    Text("${(zoom * 100).toInt()}%", style = MaterialTheme.typography.labelMedium)
                    OutlinedButton(
                        enabled = zoom < 3f,
                        onClick = { zoom = (zoom + 0.5f).coerceAtMost(3f); pan = clampPan(pan, zoom) },
                        modifier = Modifier.semantics { contentDescription = zoomInLabel }
                    ) { Text("+") }
                    if (zoom > 1f) {
                        TextButton(onClick = { zoom = 1f; pan = Offset.Zero }) {
                            Text(ksolText("Reset", "रीसेट"))
                        }
                    }
                }
                HorizontalPager(
                    state = dialogPager,
                    userScrollEnabled = zoom <= 1.01f,
                    modifier = Modifier.fillMaxWidth().weight(1f).clipToBounds()
                        .onSizeChanged { viewport = it }
                ) { pageIndex ->
                    val item = items[pageIndex]
                    val cacheKey = "${item.id}:${item.image.length}:${item.image.hashCode()}"
                    val decoded by produceState<ImageBitmap?>(bitmapCache[cacheKey], cacheKey, bitmapCache) {
                        if (bitmapCache[cacheKey] == null) {
                            val bmp = withContext(Dispatchers.Default) { decodePoster(item) }
                            if (bmp != null) {
                                while (bitmapCache.size >= 9) {
                                    val oldest = bitmapCache.keys.firstOrNull() ?: break
                                    bitmapCache.remove(oldest)
                                }
                                bitmapCache[cacheKey] = bmp
                                value = bmp
                            }
                        }
                    }
                    val image = decoded
                    val dragModifier = if (zoom > 1.01f) {
                        Modifier.pointerInput(zoom) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                pan = clampPan(pan + drag, zoom)
                            }
                        }
                    } else Modifier
                    if (image != null) {
                        Image(
                            bitmap = image,
                            contentDescription = item.title,
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize().then(dragModifier).graphicsLayer {
                                scaleX = zoom
                                scaleY = zoom
                                translationX = pan.x
                                translationY = pan.y
                            }
                        )
                    } else {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text(ksolText("Poster unavailable", "पोस्टर उपलब्ध नहीं है"))
                        }
                    }
                }
                activeItem.href?.let { href ->
                    Button(
                        onClick = { if (openLearningLink(href)) onDismiss() else linkFailed = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(ksolText("Open learning resource", "अध्ययन संसाधन खोलें"))
                    }
                }
                if (linkFailed) {
                    Text(
                        ksolText("This resource is not available inside the app yet.", "यह संसाधन अभी ऐप में उपलब्ध नहीं है।"),
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
    }
}
