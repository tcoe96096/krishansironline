package online.krishansir.shared.results

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import online.krishansir.shared.auth.*

/** Platform renderer must not retain the PDF bytes or write to public storage. */
internal interface ResultPdfRenderer {
    suspend fun render(bytes: ByteArray, index: Int): ResultPdfPage?
}
internal data class ResultPdfPage(val bitmap: ImageBitmap, val pageCount: Int)

@Composable
internal fun ResultDashboard(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession) -> StudentResultClient)?,
    renderer: ResultPdfRenderer?, exporter: NativePdfExporter?, login: () -> Unit) {
    if(controller == null || factory == null) {
        Text("Official results are not connected in this development build.")
        OutlinedButton(onClick = login) { Text("Student portal") }
        return
    }
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session = null
        if(state == StudentSessionState.SignedIn) {
            session = controller.verifiedSession()
            while(controller.hasUnexpiredSession()) delay(500L)
            session = null
        }
    }
    val current = session
    if(state != StudentSessionState.SignedIn || current == null || current.isExpired()) {
        Text("Sign in with your verified student account to see your own results.")
        OutlinedButton(onClick = login) { Text("Student login") }
        return
    }
    key(current) {
        val api = remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        ResultHistory(api,renderer,exporter)
    }
}

@Composable
private fun ResultHistory(api: StudentResultClient, renderer: ResultPdfRenderer?, exporter: NativePdfExporter?) {
    var history by remember { mutableStateOf<ResultResponse<List<ResultAttempt>>?>(null) }
    var offset by remember { mutableStateOf(0) }
    var refresh by remember { mutableStateOf(0) }
    var selected by remember { mutableStateOf<ResultAttempt?>(null) }
    var categoryFilter by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(api,offset,refresh) {
        selected = null
        categoryFilter = null
        history = null
        history = api.history(offset)
    }
    OutlinedButton(onClick = { refresh++ }) { Text("Refresh results") }
    when(val result = history) {
        null -> CircularProgressIndicator()
        ResultResponse.Unavailable -> Text("Result history could not be verified. Refresh to retry.")
        is ResultResponse.Ok -> {
            if(result.value.isEmpty()) Text("No results on this page.")
            Text("Results by examination category", style = MaterialTheme.typography.titleMedium)
            val groups = result.value.groupBy { it.category?.trim()?.lowercase() ?: "unknown:"+it.testId }
            if (groups.size > 1) {
                var expanded by remember { mutableStateOf(false) }
                Box {
                    OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(categoryFilter?.let { groups[it]?.firstOrNull()?.category ?: "Category unavailable" } ?: "All categories on this page")
                    }
                    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        DropdownMenuItem(text = { Text("All categories") }, onClick = { categoryFilter = null; expanded = false })
                        groups.forEach { (key, entries) ->
                            DropdownMenuItem(text = { Text(entries.first().category ?: "Category unavailable · "+entries.first().testId) },
                                onClick = { categoryFilter = key; expanded = false })
                        }
                    }
                }
            }
            groups.filterKeys { categoryFilter == null || it == categoryFilter }.values.forEach { group ->
                Text(group.first().category ?: "Category unavailable", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                group.forEach { attempt ->
                OutlinedCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(attempt.title ?: attempt.testId, style = MaterialTheme.typography.titleMedium)
                        Text(attempt.startedAt, style = MaterialTheme.typography.bodySmall)
                        Text(when(attempt.status) {
                            "submitted" -> "Submitted"
                            "expired" -> "Expired"
                            else -> "In progress"
                        })
                        val score = attempt.score
                        val total = attempt.total
                        if(score != null && total != null && attempt.status == "submitted") {
                            Text("Score: "+score+" / "+total, style = MaterialTheme.typography.titleLarge)
                            LinearProgressIndicator(progress = { (score / total).toFloat().coerceIn(0f,1f) }, modifier = Modifier.fillMaxWidth())
                            Text("Percentage: "+(kotlin.math.round(score / total * 10000.0) / 100.0)+"%", style = MaterialTheme.typography.labelMedium)
                        } else Text("Verified score not available")
                        if(attempt.status == "submitted") OutlinedButton(onClick = { selected = attempt }) {
                            Text("Check official scorecard")
                        }
                    }
                }
            }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(onClick = { offset -= 50 }, enabled = offset >= 50) { Text("Previous page") }
                TextButton(onClick = { offset += 50 }, enabled = result.value.size == 50 && offset < 100000) { Text("Next page") }
            }
        }
    }
    selected?.let { attempt -> key(attempt.id) { ScorecardDialog(api,attempt,renderer,exporter) { selected = null } } }
}

@Composable
private fun ScorecardDialog(api: StudentResultClient, attempt: ResultAttempt,
    renderer: ResultPdfRenderer?, exporter: NativePdfExporter?, close: () -> Unit) {
    var version by remember { mutableStateOf<ResultResponse<Int?>?>(null) }
    var page by remember { mutableStateOf<ResultPdfPage?>(null) }
    var index by remember { mutableStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    var exportMessage by remember { mutableStateOf("") }
    var confirmExport by remember { mutableStateOf(false) }
    DisposableEffect(exporter) { onDispose { exporter?.cancel() } }
    fun savePdf() {
        val native = exporter ?: return
        val expected = (version as? ResultResponse.Ok)?.value ?: return
        if(busy || page == null) return
        busy = true; exportMessage = ""
        scope.launch {
            try {
                when(val response = api.pdf(attempt.id, expected)) {
                    ResultResponse.Unavailable -> {
                        page = null
                        version = api.releasedVersion(attempt.id)
                        exportMessage = "Download could not be authorized or the release changed. Preview the current version and retry."
                    }
                    is ResultResponse.Ok -> {
                        val bytes = response.value
                        try {
                            val saved = suspendCancellableCoroutine<Boolean> { continuation ->
                                native.export(pdf = bytes, completion = object : NativePdfExportCompletion {
                                    override fun finished(saved: Boolean) {
                                        if(continuation.isActive) continuation.resume(saved)
                                    }
                                })
                            }
                            exportMessage = if(saved) "PDF saved to your selected location." else "PDF not saved."
                        } finally { bytes.fill(0) }
                    }
                }
            } catch(e: CancellationException) { throw e }
              catch(_: Exception) { exportMessage = "PDF export unavailable." }
            finally { busy = false }
        }
    }
    var refreshVersion by remember { mutableStateOf(0) }
    LaunchedEffect(api,attempt.id,refreshVersion) {
        page = null
        index = 0
        confirmExport = false
        error = false
        exportMessage = ""
        version = null
        version = api.releasedVersion(attempt.id)
    }
    fun preview(target: Int) {
        val native = renderer ?: return
        val expected = (version as? ResultResponse.Ok)?.value ?: return
        if(busy || target < 0) return
        busy = true; error = false; page = null
        scope.launch {
            try {
                val response = api.pdf(attempt.id, expected)
                if(response is ResultResponse.Ok) {
                    val bytes = response.value
                    try {
                        val rendered = native.render(bytes,target)
                        if(rendered != null && target in 0 until rendered.pageCount) {
                            index = target; page = rendered
                        } else error = true
                    } finally { bytes.fill(0) }
                } else {
                    error = true
                    version = api.releasedVersion(attempt.id)
                    index = 0
                }
            } catch(e: CancellationException) { throw e }
              catch(_: Exception) { error = true }
            finally { busy = false }
        }
    }
    Dialog(onDismissRequest = { if (!busy) close() }, properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(attempt.category?.let { "Official scorecard · $it" } ?: "Official scorecard", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = close, enabled = !busy) { Text("Close") }
                }
                when(val status = version) {
                    null -> CircularProgressIndicator()
                    ResultResponse.Unavailable -> Text("Publication could not be verified.")
                    is ResultResponse.Ok -> {
                        val released = status.value
                        if(released == null) Text("Official scorecard not released or unavailable.")
                        else {
                            Text("Released version: "+released)
                            if(renderer == null) Text("Native PDF preview is not connected yet.")
                            else if(page == null && !busy) Button(onClick = { preview(index) }) { Text("Preview PDF") }
                        }
                    }
                }
                TextButton(enabled = !busy && version != null, onClick = { refreshVersion++ }) { Text("Check current release") }
                if(busy) CircularProgressIndicator()
                if(error) Text("Preview could not be authorized or rendered.")
                page?.let { rendered ->
                    Image(rendered.bitmap,"Official scorecard page "+(index+1),
                        Modifier.weight(1f).fillMaxWidth(),contentScale = ContentScale.Fit)
                    Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(enabled = !busy && index > 0,onClick = { preview(index-1) }) { Text("Previous") }
                        Text((index+1).toString()+" / "+rendered.pageCount)
                        TextButton(enabled = !busy && index < rendered.pageCount-1,onClick = { preview(index+1) }) { Text("Next") }
                    }
                }
                if(exporter == null) Text("File export is not enabled.",style = MaterialTheme.typography.labelSmall)
                else if((version as? ResultResponse.Ok)?.value != null) {
                    OutlinedButton(onClick = { confirmExport = true }, enabled = !busy && page != null) { Text("Save official PDF") }
                    if(page == null) Text(if(renderer == null) "Use the official website to preview and save your scorecard." else "Preview the current released PDF before saving.",style = MaterialTheme.typography.labelSmall)
                }
                if(exportMessage.isNotEmpty()) Text(exportMessage,style = MaterialTheme.typography.bodySmall)
            }
        }
    }
    if(confirmExport) AlertDialog(onDismissRequest = { confirmExport = false },
        title = { Text("Save private scorecard?") },
        text = { Text("Choose where to save the PDF. A copy outside KSOL remains accessible after signing out. Only save to a location you trust.") },
        confirmButton = { TextButton(onClick = { confirmExport = false; savePdf() }) { Text("Choose location") } },
        dismissButton = { TextButton(onClick = { confirmExport = false }) { Text("Cancel") } })
}
