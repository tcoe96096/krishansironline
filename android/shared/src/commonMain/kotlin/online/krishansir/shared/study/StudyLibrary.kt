package online.krishansir.shared.study

import online.krishansir.shared.ksolText

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import online.krishansir.shared.catalog.*
import org.jetbrains.compose.resources.decodeToImageBitmap

@Composable
internal fun StudyLibrary(catalog: PublicCatalogClient, pages: StudyPageClient, initialClass: String = "All") {
    var result by remember { mutableStateOf<CatalogResult<StudyItem>?>(null) }
    var retry by remember { mutableStateOf(0) }
    var active by remember { mutableStateOf<StudyItem?>(null) }
    var selectedClass by remember(initialClass) { mutableStateOf(initialClass) }
    var query by remember { mutableStateOf("") }
    var offset by remember { mutableStateOf(0) }
    LaunchedEffect(catalog, retry, offset, selectedClass, active?.id) {
        if (active != null) return@LaunchedEffect
        result = null
        while (true) {
            result = catalog.study(offset, selectedClass.takeUnless { it == "All" })
            delay(120000L)
        }
    }
    OutlinedTextField(query, { query = it }, label = { Text(ksolText("Search subject or chapter", "विषय या अध्याय खोजें")) },
        singleLine = true, modifier = Modifier.fillMaxWidth())
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { expanded = true }) { Text(ksolText("Class: ","कक्षा: ") + selectedClass) }
        DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
            (listOf("All") + (6..12).map { it.toString() }).forEach { level ->
                DropdownMenuItem(text = { Text(level) }, onClick = { selectedClass = level; offset = 0; expanded = false })
            }
        }
    }
    when(val loaded = result) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            Text(ksolText("Study material is unavailable.", "अध्ययन सामग्री अनुपलब्ध है।"))
            OutlinedButton(onClick = { retry++ }) { Text(ksolText("Retry", "पुनः प्रयास")) }
        }
        is CatalogResult.Loaded -> {
            val items = loaded.items.filter { (selectedClass == "All" || it.classLevel == selectedClass) &&
                listOf(it.title,it.subject,it.chapter).any { field -> field.contains(query,ignoreCase = true) } }
            Text("Catalogue page " + (offset/50+1) + " · " + items.size + " matching items on this page", style = MaterialTheme.typography.labelSmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = offset > 0, onClick = { offset -= 50 }) { Text(ksolText("Previous", "पिछला")) }
                OutlinedButton(enabled = loaded.items.size == 50 && offset < 100000, onClick = { offset += 50 }) { Text(ksolText("Next", "अगला")) }
                TextButton(onClick = { retry++ }) { Text(ksolText("Refresh", "रिफ्रेश")) }
            }
            if (items.isEmpty()) Text(ksolText("No matching published material on this page.", "इस पृष्ठ पर मेल खाती प्रकाशित सामग्री नहीं है।"))
            items.forEach { item ->
                ElevatedCard(onClick = { active = item }, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.title, style = MaterialTheme.typography.titleMedium)
                        Text(ksolText("Class ","कक्षा ") + item.classLevel + " · " + item.subject + " · " + item.chapter)
                        Text(item.format.uppercase() + " · " + item.slideCount + " pages", style = MaterialTheme.typography.labelSmall)
                        BookmarkAction("material","presentation:"+item.id,item.title)
                    }
                }
            }
        }
    }
    active?.let { item -> StudyReader(item,pages) { active = null } }
}

@Composable
internal fun StudyReader(item: StudyItem, client: StudyPageClient, close: () -> Unit) {
    val pager = rememberPagerState(pageCount = { item.slideCount })
    val scope = rememberCoroutineScope()
    val progress = LocalReadingProgress.current
    var owner by remember(item.id) { mutableStateOf<String?>(null) }
    var resumeReady by remember(item.id) { mutableStateOf(false) }
    var saveEnabled by remember(item.id) { mutableStateOf(false) }
    var syncStatus by remember(item.id) { mutableStateOf("none") }
    var displayedPage by remember(item.id) { mutableStateOf(-1) }
    var lastSavedPage by remember(item.id) { mutableStateOf(-1) }
    var saving by remember(item.id) { mutableStateOf(false) }
    LaunchedEffect(item.id,item.updatedAt,progress) {
        owner = progress?.owner()
        val current = owner
        if(current != null && progress != null && item.updatedAt != null) {
            when(val saved = progress.load(item,current)) {
                is ReadingLookup.Available -> {
                    saved.position?.let { pager.scrollToPage(it.page-1) }
                    saveEnabled = true
                }
                ReadingLookup.Unavailable -> syncStatus = "unavailable"
            }
        }
        resumeReady = true
    }
    LaunchedEffect(progress,item.id,item.updatedAt) {
        while(true) {
            delay(1000L)
            if(owner != null && progress?.owner() != owner) {
                saveEnabled = false
                syncStatus = "unavailable"
                owner = null
            }
        }
    }
    // Only record a page that was successfully decoded and is currently settled.
    LaunchedEffect(resumeReady,saveEnabled,displayedPage,pager.settledPage,owner) {
        val service = progress ?: return@LaunchedEffect
        val current = owner ?: return@LaunchedEffect
        val page = pager.settledPage
        if(!resumeReady || !saveEnabled || displayedPage != page || page == lastSavedPage) return@LaunchedEffect
        delay(450L)
        saving = true
        syncStatus = "saving"
        try {
            if(service.save(item,current,page+1)) { lastSavedPage = page; syncStatus = "saved" }
            else { syncStatus = "unavailable"; saveEnabled = false }
        } finally { saving = false }
    }
    var downloadAllowed by remember(item.id) { mutableStateOf(false) }
    var controls by remember(item.id) { mutableStateOf(true) }
    var interaction by remember(item.id) { mutableStateOf(0) }
    fun showControls() { controls = true; interaction++ }
    LaunchedEffect(item.id, pager.currentPage) { downloadAllowed = false; downloadAllowed = client.downloadAllowed(item) }
    LaunchedEffect(item.id, pager.currentPage, interaction, controls) {
        if (controls) {
            delay(3500L)
            controls = false
        }
    }
    LaunchedEffect(pager.isScrollInProgress) {
        if (pager.isScrollInProgress) showControls()
    }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = Color(0xFF171B22)) {
            Box(Modifier.fillMaxSize().safeDrawingPadding().padding(4.dp)) {
                if(!resumeReady) CircularProgressIndicator(Modifier.align(Alignment.Center))
                else HorizontalPager(state = pager, userScrollEnabled = !saving, modifier = Modifier.fillMaxSize().background(Color.White)) { page ->
                    var bitmap by remember(item.id,page) { mutableStateOf<ImageBitmap?>(null) }
                    var error by remember(item.id,page) { mutableStateOf(false) }
                    var retry by remember(item.id,page) { mutableStateOf(0) }
                    LaunchedEffect(item.id,page,retry) {
                        bitmap = null; error = false
                        val bytes = client.page(item,page+1)
                        bitmap = if(bytes == null) null else withContext(Dispatchers.Default) {
                            runCatching { bytes.decodeToImageBitmap() }.getOrNull()
                        }
                        error = bitmap == null
                    }
                    LaunchedEffect(bitmap, pager.settledPage) {
                        if(bitmap != null && page == pager.settledPage) displayedPage = page
                    }
                    Box(Modifier.fillMaxSize().clickable(role = Role.Button, onClickLabel = "Show or hide viewer controls") {
                        if (controls) controls = false else showControls()
                    }, contentAlignment = Alignment.Center) {
                        val image = bitmap
                        if (image != null) Image(image, "Page " + (page+1), Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                        else if(error) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(ksolText("Page unavailable", "पृष्ठ अनुपलब्ध"), color = Color.Black)
                            TextButton(onClick = { retry++; showControls() }) { Text(ksolText("Retry", "पुनः प्रयास")) }
                        } else CircularProgressIndicator()
                    }
                }
                if (controls) {
                    Surface(Modifier.align(Alignment.TopCenter).fillMaxWidth(), color = Color(0xE6171B22), contentColor = Color.White) {
                        Row(Modifier.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(item.title, Modifier.weight(1f), maxLines = 1, style = MaterialTheme.typography.titleSmall)
                            TextButton(onClick = close, colors = ButtonDefaults.textButtonColors(contentColor = Color.White)) { Text(ksolText("Close", "बंद करें")) }
                        }
                    }
                    Surface(Modifier.align(Alignment.BottomCenter).fillMaxWidth(), color = Color(0xE6171B22), contentColor = Color.White) {
                        Column(Modifier.padding(horizontal = 8.dp, vertical = 2.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                val colors = ButtonDefaults.textButtonColors(contentColor = Color.White, disabledContentColor = Color.Gray)
                                TextButton(enabled = resumeReady && !saving && pager.currentPage > 0, colors = colors, onClick = {
                                    showControls()
                                    scope.launch { pager.animateScrollToPage(pager.currentPage-1) }
                                }) { Text(ksolText("Previous", "पिछला")) }
                                Text((pager.currentPage+1).toString() + " / " + item.slideCount)
                                TextButton(enabled = resumeReady && !saving && pager.currentPage < item.slideCount-1, colors = colors, onClick = {
                                    showControls()
                                    scope.launch { pager.animateScrollToPage(pager.currentPage+1) }
                                }) { Text(ksolText("Next", "अगला")) }
                            }
                            if(syncStatus != "none") Text(when(syncStatus) {
                                "saving" -> ksolText("Saving reading position…","पढ़ने की स्थिति सुरक्षित हो रही है…")
                                "saved" -> ksolText("Reading position synced","पढ़ने की स्थिति सिंक हुई")
                                else -> ksolText("Sync unavailable. Reading remains available.","सिंक उपलब्ध नहीं है। पढ़ना जारी रख सकते हैं।")
                            },style = MaterialTheme.typography.labelSmall)
                            Text(if(downloadAllowed) "Original download permitted by admin · export not connected"
                                else "Read only · original download unavailable", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
