package online.krishansir.shared.study

import online.krishansir.shared.ksolText

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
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
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import online.krishansir.shared.results.NativePdfExportCompletion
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
                        Text(item.format.uppercase() + " · " + item.slideCount + ksolText(" pages", " पृष्ठ"), style = MaterialTheme.typography.labelSmall)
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
    key(item.id, item.updatedAt, item.slideCount) {
        StudyReaderContent(item, client, close)
    }
}

internal fun studyPageIndex(input: String, count: Int): Int? {
    val digits = input.trim()
    if (digits.isEmpty() || digits.length > 10 || digits.any { !it.isDigit() }) return null
    val number = digits.map { it.digitToInt() }.joinToString("").toIntOrNull() ?: return null
    return if (number in 1..count) number - 1 else null
}

@Composable
private fun StudyReaderContent(item: StudyItem, client: StudyPageClient, close: () -> Unit) {
    val pager = rememberPagerState(pageCount = { item.slideCount })
    val scope = rememberCoroutineScope()
    val progress = LocalReadingProgress.current
    val exporter=LocalStudyExporter.current
    val exportHistory=LocalStudyExportHistory.current
    var exporting by remember(item.id){mutableStateOf(false)}
    var confirmDownload by remember(item.id){mutableStateOf(false)}
    var exportMessage by remember(item.id){mutableStateOf("")}
    DisposableEffect(exporter){onDispose{exporter?.cancel()}}
    fun exportOriginal(){
        val target=exporter?:return
        if(exporting)return
        exporting=true;exportMessage=""
        scope.launch {
            try {
                val bytes=client.original(item)
                if(bytes==null)exportMessage="unavailable"
                else try {
                    val saved=suspendCancellableCoroutine<Boolean>{continuation->
                        target.exportStudy(bytes,item.format,object:NativePdfExportCompletion{
                            override fun finished(saved:Boolean){if(continuation.isActive)continuation.resume(saved)}
                        })
                    }
                    if(saved) exportHistory?.record(item.title,item.format)
                    exportMessage=if(saved)"saved" else "cancelled"
                }finally{bytes.fill(0)}
            }finally{exporting=false}
        }
    }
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
                    saved.position?.takeIf { it.page in 1..item.slideCount }?.let {
                        pager.scrollToPage(it.page-1)
                        lastSavedPage = it.page-1
                    }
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
    var jump by remember { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    var zoom by remember(item.id) { mutableStateOf(1f) }
    LaunchedEffect(pager.currentPage) { zoom = 1f }
    LaunchedEffect(item.id, resumeReady, exporter) {
        if (resumeReady && exporter != null) {
            downloadAllowed = client.downloadAllowed(item)
        } else {
            downloadAllowed = false
        }
    }
    LaunchedEffect(exportMessage) {
        if (exportMessage.isNotEmpty()) {
            delay(4000L)
            exportMessage = ""
        }
    }
    LaunchedEffect(item.id, pager.currentPage, interaction, controls, jump, resumeReady) {
        if (controls && !jump && resumeReady) {
            delay(3500L)
            controls = false
        }
    }
    LaunchedEffect(pager.isScrollInProgress) {
        if (pager.isScrollInProgress) showControls()
    }
    if(confirmDownload) AlertDialog(onDismissRequest={confirmDownload=false},
        title={Text(ksolText("Save original material?","मूल अध्ययन सामग्री सुरक्षित करें?"))},
        text={Text(ksolText("Only admin-enabled files up to 20 MiB. A saved copy remains on your device if permission changes later.","केवल एडमिन से अनुमत 20 MiB तक की फ़ाइल। बाद में अनुमति बदलने पर भी सुरक्षित प्रति फोन पर रह सकती है।"))},
        confirmButton={TextButton(onClick={confirmDownload=false;exportOriginal()}){Text(ksolText("Choose location","स्थान चुनें"))}},
        dismissButton={TextButton(onClick={confirmDownload=false}){Text(ksolText("Cancel","रद्द करें"))}})
    Dialog(onDismissRequest = {if(!exporting)close()}, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        if (jump) {
            val target = studyPageIndex(input, item.slideCount)
            fun dismissJump() { jump = false; showControls() }
            AlertDialog(
                onDismissRequest = { dismissJump() },
                title = { Text(ksolText("Go to page", "पृष्ठ पर जाएँ")) },
                text = {
                    OutlinedTextField(
                        value = input, onValueChange = { input = it },
                        label = { Text(ksolText("Page number", "पृष्ठ संख्या") + " (1–" + item.slideCount + ")") },
                        singleLine = true, isError = input.isNotEmpty() && target == null,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number)
                    )
                },
                confirmButton = {
                    TextButton(enabled = target != null && !saving && !exporting, onClick = {
                        if (target != null && !saving && !exporting) {
                            dismissJump()
                            scope.launch { pager.scrollToPage(target) }
                        }
                    }) { Text(ksolText("Go", "जाएँ")) }
                },
                dismissButton = {
                    TextButton(onClick = { dismissJump() }) { Text(ksolText("Cancel", "रद्द करें")) }
                }
            )
        }
        Surface(Modifier.fillMaxSize(), color = Color(0xFF171B22)) {
            Box(Modifier.fillMaxSize().safeDrawingPadding().padding(4.dp)) {
                if(!resumeReady) CircularProgressIndicator(Modifier.align(Alignment.Center))
                else HorizontalPager(state = pager, userScrollEnabled = !saving && zoom == 1f, modifier = Modifier.fillMaxSize().background(Color.White)) { page ->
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
                        if (image != null) {
                            val scale = if (page == pager.currentPage) zoom else 1f
                            var viewport by remember(item.id,page) { mutableStateOf(IntSize.Zero) }
                            var pan by remember(item.id,page,scale) { mutableStateOf(Offset.Zero) }
                            val fittedRatio = if(viewport.width > 0 && viewport.height > 0)
                                minOf(viewport.width.toFloat()/image.width, viewport.height.toFloat()/image.height) else 0f
                            val maxX = ((image.width*fittedRatio*scale-viewport.width)/2f).coerceAtLeast(0f)
                            val maxY = ((image.height*fittedRatio*scale-viewport.height)/2f).coerceAtLeast(0f)
                            Box(Modifier.fillMaxSize().clipToBounds().onSizeChanged { viewport = it }
                                .then(if(scale>1f) Modifier.pointerInput(scale,maxX,maxY) {
                                    detectDragGestures { change, amount ->
                                        change.consume()
                                        pan = Offset((pan.x+amount.x).coerceIn(-maxX,maxX),
                                            (pan.y+amount.y).coerceIn(-maxY,maxY))
                                    }
                                } else Modifier), contentAlignment=Alignment.Center) {
                                Image(image, ksolText("Page ", "पृष्ठ ")+(page+1),
                                    Modifier.fillMaxSize().graphicsLayer {
                                        scaleX=scale; scaleY=scale
                                        translationX=pan.x.coerceIn(-maxX,maxX)
                                        translationY=pan.y.coerceIn(-maxY,maxY)
                                    },contentScale=ContentScale.Fit)
                            }
                        }
                        else if(error) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(ksolText("Page unavailable", "पृष्ठ अनुपलब्ध"), color = Color.Black)
                            TextButton(onClick = { retry++; showControls() }) { Text(ksolText("Retry", "पुनः प्रयास")) }
                        } else CircularProgressIndicator()
                    }
                }
                if (controls || exporting || exportMessage.isNotEmpty()) {
                    Surface(Modifier.align(Alignment.TopCenter).fillMaxWidth(), color = Color(0xE6171B22), contentColor = Color.White) {
                        Row(Modifier.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(item.title, Modifier.weight(1f), maxLines = 1, style = MaterialTheme.typography.titleSmall)
                            TextButton(onClick = close, enabled=!exporting, colors = ButtonDefaults.textButtonColors(contentColor = Color.White)) { Text(ksolText("Close", "बंद करें")) }
                        }
                    }
                    Surface(Modifier.align(Alignment.BottomCenter).fillMaxWidth(), color = Color(0xE6171B22), contentColor = Color.White) {
                        Column(Modifier.padding(horizontal = 8.dp, vertical = 2.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                val colors = ButtonDefaults.textButtonColors(contentColor = Color.White, disabledContentColor = Color.Gray)
                                TextButton(enabled = resumeReady && !saving && pager.currentPage > 0, colors = colors, onClick = {
                                    showControls()
                                    scope.launch { pager.animateScrollToPage((pager.currentPage-1).coerceAtLeast(0)) }
                                }) { Text(ksolText("Previous", "पिछला")) }
                                TextButton(enabled = resumeReady && !saving && !exporting && !pager.isScrollInProgress && item.slideCount > 1,
                                    colors = colors, contentPadding = PaddingValues(horizontal = 4.dp), onClick = {
                                        input = ""
                                        jump = true
                                    }) {
                                    Text((pager.currentPage+1).toString() + " / " + item.slideCount + if (item.slideCount > 1) " ▾" else "")
                                }
                                TextButton(enabled = resumeReady && !saving && pager.currentPage < item.slideCount-1, colors = colors, onClick = {
                                    showControls()
                                    scope.launch { pager.animateScrollToPage((pager.currentPage+1).coerceAtMost(item.slideCount-1)) }
                                }) { Text(ksolText("Next", "अगला")) }
                            }
                            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.Center,
                                verticalAlignment=Alignment.CenterVertically) {
                                val colors=ButtonDefaults.textButtonColors(contentColor=Color.White,disabledContentColor=Color.Gray)
                                TextButton(enabled=resumeReady && zoom>1f,colors=colors,onClick={zoom=(zoom-.5f).coerceAtLeast(1f);showControls()}) { Text("−") }
                                TextButton(enabled=resumeReady,colors=colors,onClick={zoom=1f;showControls()}) { Text((zoom*100).toInt().toString()+"% · "+ksolText("Fit","फिट")) }
                                TextButton(enabled=resumeReady && zoom<3f,colors=colors,onClick={zoom=(zoom+.5f).coerceAtMost(3f);showControls()}) { Text("+") }
                            }
                            if(syncStatus != "none") Text(when(syncStatus) {
                                "saving" -> ksolText("Saving reading position…","पढ़ने की स्थिति सुरक्षित हो रही है…")
                                "saved" -> ksolText("Reading position synced","पढ़ने की स्थिति सिंक हुई")
                                else -> ksolText("Sync unavailable. Reading remains available.","सिंक उपलब्ध नहीं है। पढ़ना जारी रख सकते हैं।")
                            },style = MaterialTheme.typography.labelSmall)
                            if(downloadAllowed && exporter!=null) TextButton(enabled=!exporting,onClick={confirmDownload=true;showControls()}) {
                                Text(ksolText("Download original","मूल फ़ाइल डाउनलोड करें"),color=Color.White)
                            } else Text(ksolText("Read only · original download unavailable","केवल पढ़ें · मूल फ़ाइल डाउनलोड उपलब्ध नहीं"),style=MaterialTheme.typography.labelSmall)
                            if(exporting) LinearProgressIndicator(Modifier.fillMaxWidth())
                            if(exportMessage.isNotEmpty()) Text(when(exportMessage){
                                "saved" -> ksolText("File saved","फ़ाइल सुरक्षित हुई")
                                "cancelled" -> ksolText("File not saved","फ़ाइल सुरक्षित नहीं हुई")
                                else -> ksolText("Download unavailable, disabled or above 20 MiB","डाउनलोड अनुपलब्ध, बंद या 20 MiB से बड़ा है")
                            },style=MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
