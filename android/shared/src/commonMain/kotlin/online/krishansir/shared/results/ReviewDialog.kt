package online.krishansir.shared.results

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import online.krishansir.shared.ksolText

@Composable
internal fun ReviewDialog(api: StudentResultClient, id: String, exporter: NativePdfExporter?,
    stillCurrent: suspend () -> Boolean, close: () -> Unit) {
    val defaultLanguage = ksolText("en", "hi")
    var language by remember { mutableStateOf(defaultLanguage) }
    var refresh by remember { mutableStateOf(0) }
    var result by remember(language, refresh) { mutableStateOf<ResultResponse<TestReview?>?>(null) }
    var filter by remember { mutableStateOf(0) }
    var saving by remember { mutableStateOf(false) }
    var saved by remember { mutableStateOf<Boolean?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(language, refresh) {
        val response = api.review(id, language)
        if (stillCurrent()) result = response else close()
    }
    DisposableEffect(exporter) { onDispose { if (saving) exporter?.cancel() } }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.safeDrawingPadding().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TextButton(onClick = close) { Text(ksolText("Close", "बंद करें")) }
                    TextButton(enabled = !saving, onClick = {
                        language = if (language == "hi") "en" else "hi"
                        saved = null
                    }) { Text(if (language == "hi") "English" else "हिन्दी") }
                    if (exporter is NativeReviewExporter) {
                        Button(enabled = !saving && (result as? ResultResponse.Ok)?.value != null, onClick = {
                            saving = true
                            saved = null
                            scope.launch {
                                val fresh = (api.review(id, language) as? ResultResponse.Ok)?.value
                                if (!stillCurrent()) { close(); return@launch }
                                if (fresh == null) {
                                    result = ResultResponse.Unavailable
                                    saving = false
                                    return@launch
                                }
                                result = ResultResponse.Ok(fresh)
                                exporter.exportReview(fresh.document(), object : NativePdfExportCompletion {
                                    override fun finished(savedResult: Boolean) {
                                        saved = savedResult
                                        saving = false
                                    }
                                })
                            }
                        }) { Text(ksolText("Full PDF", "पूरी PDF")) }
                    }
                }
                if (saving) LinearProgressIndicator(Modifier.fillMaxWidth())
                saved?.let { Text(if (it) ksolText("PDF saved", "PDF सहेजी गई") else ksolText("PDF not saved", "PDF नहीं सहेजी गई")) }
                when (val response = result) {
                    null -> CircularProgressIndicator()
                    ResultResponse.Unavailable -> {
                        Text(ksolText("Could not verify this review.", "उत्तर समीक्षा सत्यापित नहीं हुई।"))
                        OutlinedButton(onClick = { refresh++ }) { Text(ksolText("Retry","पुनः प्रयास")) }
                    }
                    is ResultResponse.Ok -> {
                        val data = response.value
                        if (data == null) {
                            Text(ksolText("Review opens after all allowed attempts are finished.", "सभी अनुमत प्रयास पूरे होने पर समीक्षा खुलेगी।"))
                        } else {
                            val list = rememberLazyListState()
                            val visible = remember(data, filter) { data.items.filter { filter == 0 || it.group == filter } }
                            LaunchedEffect(filter) { list.scrollToItem(0) }
                            var menu by remember { mutableStateOf(false) }
                            Box {
                                OutlinedButton(onClick = { menu = true }) { Text(data.labels[filter] + " · " + visible.size) }
                                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                    data.labels.forEachIndexed { index, label ->
                                        DropdownMenuItem(text = { Text(label) }, onClick = { menu = false; filter = index })
                                    }
                                }
                            }
                            LazyColumn(state = list, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                item {
                                    Text(data.header, style = MaterialTheme.typography.titleMedium)
                                    Text(data.summary, style = MaterialTheme.typography.bodySmall)
                                }
                                items(visible, key = { it.number }) { q ->
                                    OutlinedCard(Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text("Q${q.number} · " + data.labels[q.group], color = if (q.group == 2) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                                            Text(q.question, style = MaterialTheme.typography.titleMedium)
                                            q.options.forEachIndexed { i, value -> Text("${i+1}. $value") }
                                            HorizontalDivider()
                                            Text(data.answers(q), style = MaterialTheme.typography.labelLarge)
                                            Text(data.explanation(q))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
