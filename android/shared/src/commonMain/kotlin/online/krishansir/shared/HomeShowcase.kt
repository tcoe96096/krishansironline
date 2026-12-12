package online.krishansir.shared

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import kotlin.time.TimeSource
import kotlinx.coroutines.launch
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader
import org.jetbrains.compose.resources.decodeToImageBitmap
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

/** Reject unexpectedly large JPEG dimensions before passing bytes to the image decoder. */
internal fun boundedPosterJpeg(bytes: ByteArray, maxBytes: Int = 135000): Boolean {
    if (bytes.size !in 4..maxBytes || (bytes[0].toInt() and 255) != 255 || (bytes[1].toInt() and 255) != 216) return false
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
internal fun HomeShowcase(catalog: PublicCatalogClient?, pages: StudyPageClient?, openStudy: () -> Unit, openNews: () -> Unit, newsArchive: CurrentAffairsClient? = null) {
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
    var materials by remember(catalog) { mutableStateOf<List<StudyItem>?>(null) }
    var headlines by remember(catalog) { mutableStateOf<List<HomeHeadline>?>(null) }
    var refresh by remember { mutableStateOf(0) }
    var headlinesStale by remember(catalog) { mutableStateOf(false) }
    var lastHeadlineSuccess by remember(catalog) { mutableStateOf<kotlin.time.TimeMark?>(null) }
    LaunchedEffect(catalog, refresh) {
        while(true) {
            materials = when(val result = catalog.study(limit = 4)) {
                is CatalogResult.Loaded -> result.items.take(4)
                else -> null
            }
            delay(60000)
        }
    }
    LaunchedEffect(catalog, refresh) {
        while(true) {
            val fresh = catalog.homeHeadlines()
            if (fresh != null) {
                headlines = fresh
                headlinesStale = false
                lastHeadlineSuccess = TimeSource.Monotonic.markNow()
            } else {
                val recent = lastHeadlineSuccess?.elapsedNow()?.inWholeSeconds?.let { it < 600 } == true
                if (!recent) headlines = null
                headlinesStale = recent && headlines != null
            }
            delay(60000)
        }
    }
    val uri = LocalUriHandler.current
    var linkFailed by remember { mutableStateOf(false) }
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
                    val bytes = pages.page(item, 1)
                    image = if (bytes == null) null else withContext(Dispatchers.Default) {
                        runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                    }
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
    var selectedNews by remember { mutableStateOf<HomeHeadline?>(null) }
    selectedNews?.let { headline ->
        HeadlineDetail(headline, newsArchive, close = { selectedNews = null }, openArchive = { selectedNews = null; openNews() })
    }
    val news = headlines.orEmpty()
    if (news.isNotEmpty()) {
        if (headlinesStale) Text("Last fetched headlines · offline or refresh unavailable", style = MaterialTheme.typography.labelSmall)
        key(news.map { it.id }) {
            HomeNewsPager(news.take(5), catalog, headlinesStale, selectedNews != null) { selectedNews = it }
        }
    }
    if (materials == null || headlines == null || headlinesStale) {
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

/** Website homepage notices; never keep an expired or unpublished cached feed after a failed refresh. */
@Composable
internal fun HomeAnnouncements(catalog: PublicCatalogClient?, openTests: () -> Unit, openExams: () -> Unit) {
    if (catalog == null) return
    var notices by remember(catalog) { mutableStateOf<List<HomeNotice>>(emptyList()) }
    var hindi by remember { mutableStateOf(false) }
    var selectedId by remember(catalog) { mutableStateOf<String?>(null) }
    var showAll by remember { mutableStateOf(false) }
    val uri = LocalUriHandler.current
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
        AlertDialog(onDismissRequest = { selectedId = null },
            title = { Text(if (hindi) selected.titleHi else selected.title) },
            text = {
                Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState())) {
                    Text(if (hindi) selected.detailsHi else selected.details)
                    if (linkFailed) Text(if (hindi) "लिंक नहीं खुला।" else "Unable to open resource.", color = MaterialTheme.colorScheme.error)
                }
            },
            confirmButton = {
                val link = selected.link
                if (link != null) TextButton(onClick = {
                    val path = link.removePrefix("https://krishansir.online").removePrefix(":443").substringBefore('?').substringBefore('#').trimEnd('/')
                    when (path) {
                        "/online-tests" -> { selectedId = null; openTests() }
                        "/all-exams" -> { selectedId = null; openExams() }
                        else -> { linkFailed = runCatching { uri.openUri(link) }.isFailure }
                    }
                }) { Text(if (hindi) "संसाधन देखें" else "Open resource") }
            },
            dismissButton = { TextButton(onClick = { selectedId = null }) { Text(if (hindi) "बंद करें" else "Close") } })
    }
    if (notices.isEmpty()) return
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(if (hindi) "सूचनाएँ एवं घोषणाएँ" else "Announcements & Notices",
                    Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                TextButton(onClick = { hindi = !hindi }) { Text(if (hindi) "EN" else "हिंदी") }
            }
            val visible = if (showAll) notices else notices.take(4)
            visible.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Column(Modifier.fillMaxWidth().clickable(role = Role.Button) { selectedId = item.id }.padding(vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(item.category + if (item.pinned) (if (hindi) " · प्रमुख" else " · Featured") else "",
                        style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    Text(if (hindi) item.titleHi else item.title, style = MaterialTheme.typography.titleSmall,
                        maxLines = 3, overflow = TextOverflow.Ellipsis)
                    val details = if (hindi) item.detailsHi else item.details
                    if (details.isNotBlank()) Text(details, style = MaterialTheme.typography.bodySmall,
                        maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            if (notices.size > 4) TextButton(onClick = { showAll = !showAll }) {
                Text(if (showAll) (if (hindi) "कम देखें" else "Show less") else (if (hindi) "सभी देखें" else "View all"))
            }
        }
    }
}

/** Four most recently updated published tests, refreshed while the home screen is visible. */
@Composable
internal fun HomeLatestTests(catalog: PublicCatalogClient?, openTests: () -> Unit, openTest: (String) -> Unit) {
    if (catalog == null) return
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
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Latest test updates", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                TextButton(onClick = openTests) { Text("View all") }
            }
            if (stale) Text("Last fetched tests · refresh unavailable", style = MaterialTheme.typography.labelSmall)
            tests.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(item.titleEn, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    val category = if (item.audience == "school") "Class " + item.classLevel else item.targetExam.orEmpty()
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("$category · ${item.durationMinutes} min · ${item.totalMarks} marks", Modifier.weight(1f), style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                        TextButton(onClick = { openTest(item.id) }) { Text("Start test") }
                    }
                }
            }
        }
    }
}

/** Dedicated tall news frame; other homepage carousels retain their original layout. */
@Composable
private fun HomeNewsPager(news: List<HomeHeadline>, catalog: PublicCatalogClient, stale: Boolean, reading: Boolean, openNews: (HomeHeadline) -> Unit) {
    if (news.isEmpty()) return
    val pager = rememberPagerState(pageCount = { news.size })
    val scope = rememberCoroutineScope()
    var playing by remember { mutableStateOf(true) }
    LaunchedEffect(playing, news.size, stale, reading) {
        while (playing && !stale && !reading && news.size > 1) {
            delay(7000L)
            if (!pager.isScrollInProgress) {
                val next = (pager.currentPage + 1) % news.size
                if (next == 0) pager.scrollToPage(0) else pager.animateScrollToPage(next)
            }
        }
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween) {
        Text("Latest news", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
        if (news.size > 1) TextButton(onClick = { playing = !playing }, enabled = !stale) {
            Text(if (playing) "Pause" else "Play", style = MaterialTheme.typography.labelMedium)
        }
    }
    OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large) {
        Box(Modifier.fillMaxWidth().aspectRatio(5f / 4f).background(MaterialTheme.colorScheme.surfaceVariant)) {
            HorizontalPager(state = pager, modifier = Modifier.fillMaxSize()) { index ->
                val item = news[index]
                val image by produceState<ImageBitmap?>(null, item.id, item.imageUrl, catalog, stale) {
                    if (!stale) {
                        value = null
                        val bytes = catalog.headlinePhoto(item)
                        if (bytes != null) value = withContext(Dispatchers.Default) {
                            runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                        }
                    }
                }
                Box(Modifier.fillMaxSize().clickable(role = Role.Button, onClickLabel = "Read this headline", onClick = { openNews(item) })) {
                    val photo = image
                    if (photo != null) {
                        Image(photo, item.title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    }
                    val shade = if (photo != null) listOf(Color.Transparent, Color(0xC91A1227), Color(0xED1A1227))
                        else listOf(Color.Transparent, Color(0xE64C117E), Color(0xFF35104F))
                    Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                        .background(Brush.verticalGradient(shade))
                        .padding(start = 12.dp, end = 12.dp, top = 32.dp, bottom = 36.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.date + " · " + item.source, color = Color(0xFFFFDCC8),
                            style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(item.title, color = Color.White, style = MaterialTheme.typography.titleMedium,
                            maxLines = 4, overflow = TextOverflow.Ellipsis)
                        Text("Read more ›", color = Color(0xFFFFDCC8), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            if (news.size > 1) Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
                news.indices.forEach { index ->
                    val selected = pager.currentPage == index
                    Box(Modifier.size(34.dp, 28.dp).clickable(role = Role.Button,
                        onClickLabel = "News slide ${index + 1}") {
                        scope.launch { pager.animateScrollToPage(index) }
                    }, contentAlignment = Alignment.Center) {
                        Box(Modifier.size(if (selected) 9.dp else 6.dp).clip(CircleShape)
                            .background(if (selected) Color(0xFFFFB574) else Color(0xFFD8CDE4)))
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
    var language by remember(headline.id) { mutableStateOf("en") }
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
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Current affairs", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                    TextButton(onClick = close) { Text("Close") }
                }
                val story = article
                if (story != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(language == "en", { language = "en" }, label = { Text("English") }, enabled = "en" in story.titles)
                    FilterChip(language == "hi", { language = "hi" }, label = { Text("हिंदी") }, enabled = "hi" in story.titles)
                }
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(headline.date + " · " + headline.source, style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.secondary)
                    Text(story?.titles?.get(language) ?: story?.titles?.values?.firstOrNull() ?: headline.title,
                        style = MaterialTheme.typography.headlineSmall)
                    if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
                    else if (story != null) {
                        Text(story.category, style = MaterialTheme.typography.labelMedium)
                        Text(story.summaries[language] ?: story.summaries.values.firstOrNull().orEmpty(),
                            style = MaterialTheme.typography.bodyLarge)
                        Text(if (story.automatic) "Automated digest" else "Reviewed archive",
                            style = MaterialTheme.typography.labelSmall)
                    } else {
                        Text("The matching archived summary is not available yet. The original headline is shown above.")
                        TextButton(onClick = { retry++ }) { Text("Retry") }
                    }
                }
                OutlinedButton(onClick = openArchive, modifier = Modifier.fillMaxWidth()) { Text("All current affairs") }
            }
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


/** Full-width, first content block. Same published poster data, original aspect, no zoom animation. */
@Composable
internal fun WebsiteTopPoster(catalog: PublicCatalogClient?) {
    if (catalog == null) {
        Text("Website poster connection unavailable", modifier = Modifier.padding(KsolSpace.lg),
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    var feed by remember(catalog) { mutableStateOf<HomePosterFeed?>(null) }
    var loaded by remember(catalog) { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    LaunchedEffect(catalog, retry) {
        while (true) {
            feed = catalog.homePosters()
            loaded = true
            delay(60000L)
        }
    }
    val published = feed
    if (published == null) {
        Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
            Box(Modifier.fillMaxWidth().aspectRatio(1920f / 900f), contentAlignment = Alignment.Center) {
                if (!loaded) CircularProgressIndicator()
                else TextButton(onClick = { retry++ }) { Text("Retry loading website posters") }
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
        var linkFailed by remember { mutableStateOf(false) }
        val uri = LocalUriHandler.current
        LaunchedEffect(playing, expanded, published.seconds, items.size) {
            while (playing && !expanded && items.size > 1) {
                delay(published.seconds * 1000L)
                if (!pager.isScrollInProgress) pager.animateScrollToPage((pager.currentPage + 1) % items.size)
            }
        }
        Box(Modifier.fillMaxWidth().aspectRatio(1920f / 900f)
            .background(MaterialTheme.colorScheme.surfaceVariant)) {
            HorizontalPager(state = pager, modifier = Modifier.fillMaxSize()) { i ->
                val item = items[i]
                val decoded by produceState<ImageBitmap?>(null, item.image) {
                    value = null
                    value = withContext(Dispatchers.Default) { decodePoster(item) }
                }
                val image = decoded
                if (image != null) {
                    Image(image, item.title, Modifier.fillMaxSize().clickable(
                        enabled = items.size > 1, role = Role.Button,
                        onClickLabel = if (playing) "Pause slideshow" else "Play slideshow"
                    ) { playing = !playing }, contentScale = ContentScale.Fit)
                } else Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("Poster preview unavailable")
                }
            }
            Row(Modifier.align(Alignment.TopEnd).padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(color = Color(0xCC29233B), contentColor = Color.White, shape = MaterialTheme.shapes.small) {
                    Text("${pager.currentPage + 1}/${items.size}", modifier = Modifier.padding(8.dp),
                        style = MaterialTheme.typography.labelSmall)
                }
                Button(onClick = { expanded = true }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xCC29233B), contentColor = Color.White)) { Text("Full view") }
            }
            if (items.size > 1) Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                listOf("Prev", if (playing) "Pause" else "Play", "Next").forEachIndexed { index, label ->
                    Button(onClick = {
                        when(index) {
                            0 -> scope.launch { pager.animateScrollToPage((pager.currentPage + items.size - 1) % items.size) }
                            1 -> playing = !playing
                            else -> scope.launch { pager.animateScrollToPage((pager.currentPage + 1) % items.size) }
                        }
                    }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xCC29233B), contentColor = Color.White)) {
                        Text(label, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
        if (expanded) {
            val item = items[pager.currentPage.coerceIn(0, items.lastIndex)]
            Dialog(onDismissRequest = { expanded = false }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
                    Column(Modifier.fillMaxSize().padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(item.title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                            TextButton(onClick = { expanded = false }) { Text("Close") }
                        }
                        val decoded by produceState<ImageBitmap?>(null, item.image) {
                            value = null
                            value = withContext(Dispatchers.Default) { decodePoster(item) }
                        }
                        val image = decoded
                        if (image != null) Image(image, item.title, Modifier.fillMaxWidth().weight(1f), contentScale = ContentScale.Fit)
                        else Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) { Text("Poster unavailable") }
                        item.href?.let { href -> TextButton(onClick = { linkFailed = runCatching { uri.openUri(href) }.isFailure }) { Text("Open website link") } }
                        if (linkFailed) Text("Could not open website link.", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}
