package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.coroutines.CancellationException
import online.krishansir.shared.catalog.PublicCatalogClient
import online.krishansir.shared.catalog.CatalogResult
import online.krishansir.shared.catalog.PublishedYouTubeLesson

/** The original in-app MP4 player is retained; YouTube plays only by explicit external action. */
@Composable
internal fun NativeMediaLibrary(catalog: PublicCatalogClient?, positions: LessonPositions, retryRead: () -> Unit) {
    var youtube by remember { mutableStateOf(false) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!youtube, { youtube = false }, label = { Text(ksolText("Video lessons","वीडियो पाठ")) })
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
    LaunchedEffect(catalog, level, offset, reload) {
        loading = true; failure = false; openError = false; rows = emptyList(); more = false
        when (val result = catalog?.youtubeLessons(level, offset)) {
            is CatalogResult.Loaded -> { rows = result.items; more = rows.size == 30 }
            else -> failure = true
        }
        loading = false
    }
    Text(ksolText("Published YouTube lessons","प्रकाशित YouTube पाठ"), style = MaterialTheme.typography.titleLarge)
    Text(ksolText("Only lesson details are loaded here. Watch opens the official YouTube app or website. No automatic playback or download.","यहाँ केवल पाठ की जानकारी लोड होती है। देखने पर आधिकारिक YouTube ऐप या वेबसाइट खुलेगी। स्वतः प्लेबैक या डाउनलोड नहीं।"),style=MaterialTheme.typography.bodySmall)
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
        Box {
            OutlinedButton(onClick={classMenu=true},enabled=!opening) { Text(level ?: ksolText("All classes","सभी कक्षाएँ")) }
            DropdownMenu(expanded=classMenu,onDismissRequest={classMenu=false}) {
                (listOf<String?>(null)+(6..12).map{it.toString()}).forEach { value ->
                    DropdownMenuItem(text={Text(value ?: ksolText("All classes","सभी कक्षाएँ"))},onClick={classMenu=false;level=value;offset=0})
                }
            }
        }
        TextButton(onClick={reload++},enabled=!loading&&!opening) { Text(ksolText("Refresh","रिफ्रेश")) }
    }
    if(loading) CircularProgressIndicator()
    else if(failure) Text(ksolText("Published lesson catalogue unavailable. Retry.","प्रकाशित पाठ सूची उपलब्ध नहीं। पुनः प्रयास करें।"))
    else {
        if(rows.isEmpty()) Text(ksolText("No published videos on this page.","इस पृष्ठ पर प्रकाशित वीडियो नहीं हैं।"))
        rows.forEach { lesson ->
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                    Text(lesson.title,style=MaterialTheme.typography.titleMedium)
                    Text(ksolText("Class ","कक्षा ")+lesson.level+" · "+lesson.subject+" · "+lesson.chapter)
                    TextButton(enabled=!opening,onClick={
                        if(opening)return@TextButton
                        opening=true;openError=false
                        scope.launch {
                            try {
                                val confirmed=(catalog?.publishedYouTubeLesson(lesson.id) as? CatalogResult.Loaded<PublishedYouTubeLesson>)?.items?.singleOrNull()
                                if(confirmed==null || confirmed!=lesson) openError=true
                                else uri.openUri(confirmed.watchUrl)
                            } catch(e: CancellationException) { throw e }
                              catch(_: Exception) { openError=true }
                              finally { opening=false }
                        }
                    }) { Text(ksolText("Watch on YouTube","YouTube पर देखें")) }
                }
            }
        }
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            OutlinedButton(enabled=offset>0&&!opening,onClick={offset=(offset-30).coerceAtLeast(0)}) { Text(ksolText("Previous","पिछला")) }
            OutlinedButton(enabled=more&&offset<99970&&!opening,onClick={offset+=30}) { Text(ksolText("Next","अगला")) }
        }
    }
    if(openError) Text(ksolText("Video changed or is unavailable. Refresh before retrying.","वीडियो बदला है या उपलब्ध नहीं है। पहले रिफ्रेश करें।"),color=MaterialTheme.colorScheme.error)
}
