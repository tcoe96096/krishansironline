package online.krishansir.shared.study

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
    OutlinedTextField(query, { query = it }, label = { Text("Search subject or chapter") },
        singleLine = true, modifier = Modifier.fillMaxWidth())
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { expanded = true }) { Text("Class: " + selectedClass) }
        DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
            (listOf("All") + (6..12).map { it.toString() }).forEach { level ->
                DropdownMenuItem(text = { Text(level) }, onClick = { selectedClass = level; offset = 0; expanded = false })
            }
        }
    }
    when(val loaded = result) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            Text("Study material is unavailable.")
            OutlinedButton(onClick = { retry++ }) { Text("Retry") }
        }
        is CatalogResult.Loaded -> {
            val items = loaded.items.filter { (selectedClass == "All" || it.classLevel == selectedClass) &&
                listOf(it.title,it.subject,it.chapter).any { field -> field.contains(query,ignoreCase = true) } }
            Text("Catalogue page " + (offset/50+1) + " · " + items.size + " matching items on this page", style = MaterialTheme.typography.labelSmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = offset > 0, onClick = { offset -= 50 }) { Text("Previous") }
                OutlinedButton(enabled = loaded.items.size == 50 && offset < 100000, onClick = { offset += 50 }) { Text("Next") }
                TextButton(onClick = { retry++ }) { Text("Refresh") }
            }
            if (items.isEmpty()) Text("No matching published material on this page.")
            items.forEach { item ->
                ElevatedCard(onClick = { active = item }, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.title, style = MaterialTheme.typography.titleMedium)
                        Text("Class " + item.classLevel + " · " + item.subject + " · " + item.chapter)
                        Text(item.format.uppercase() + " · " + item.slideCount + " pages", style = MaterialTheme.typography.labelSmall)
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
    var downloadAllowed by remember(item.id) { mutableStateOf(false) }
    LaunchedEffect(item.id, pager.currentPage) { downloadAllowed = false; downloadAllowed = client.downloadAllowed(item) }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(8.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(item.title, Modifier.weight(1f), maxLines = 2, style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = close) { Text("Close") }
                }
                HorizontalPager(state = pager, modifier = Modifier.weight(1f).fillMaxWidth().background(Color.White)) { page ->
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
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        val image = bitmap
                        if (image != null) Image(image, "Page " + (page+1), Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
                        else if(error) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Page unavailable", color = Color.Black)
                            TextButton(onClick = { retry++ }) { Text("Retry") }
                        } else CircularProgressIndicator()
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    TextButton(enabled = pager.currentPage > 0, onClick = { scope.launch { pager.animateScrollToPage(pager.currentPage-1) } }) { Text("Previous") }
                    Text((pager.currentPage+1).toString() + " / " + item.slideCount)
                    TextButton(enabled = pager.currentPage < item.slideCount-1, onClick = { scope.launch { pager.animateScrollToPage(pager.currentPage+1) } }) { Text("Next") }
                }
                Text(if(downloadAllowed) "Original download permitted by admin · export not connected"
                    else "Read only · original download unavailable", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}
