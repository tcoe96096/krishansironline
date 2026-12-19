package online.krishansir.shared.results

import online.krishansir.shared.ksolText
import online.krishansir.shared.notifications.ResultFocus
import online.krishansir.shared.notifications.readyResults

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
    renderer: ResultPdfRenderer?, exporter: NativePdfExporter?,
    resumeTest: ((String) -> Unit)? = null,
    focus: ResultFocus? = null, showAll: () -> Unit = {}, login: () -> Unit) {
    if(controller == null || factory == null) {
        Text(ksolText("Official results are not connected in this development build.", "इस विकास बिल्ड में आधिकारिक परिणाम जुड़े नहीं हैं।"))
        OutlinedButton(onClick = login) { Text(ksolText("Student portal", "विद्यार्थी पोर्टल")) }
        return
    }
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session = null
        if(state == StudentSessionState.SignedIn) {
            while (true) {
                session = controller.verifiedSession()
                if (session == null) break
                delay(500L)
            }
        }
    }
    val current = session
    if(state != StudentSessionState.SignedIn || current == null || current.isExpired()) {
        Text(ksolText("Sign in with your verified student account to see your own results.", "अपने परिणाम देखने के लिए सत्यापित विद्यार्थी खाते से लॉगिन करें।"))
        OutlinedButton(onClick = login) { Text(ksolText("Student login", "विद्यार्थी लॉगिन")) }
        return
    }
    key(current) {
        val api = remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        ResultHistory(api,renderer,exporter,focus?.forAccount(current.userId),showAll,resumeTest) {
            controller.verifiedSession() === current
        }
    }
}

@Composable
private fun ResultHistory(api: StudentResultClient, renderer: ResultPdfRenderer?, exporter: NativePdfExporter?,
    focused: Set<String>?, showAll: () -> Unit, resumeTest: ((String) -> Unit)?, stillCurrent: suspend () -> Boolean) {
    var history by remember { mutableStateOf<ResultResponse<List<ResultAttempt>>?>(null) }
    var offset by remember { mutableStateOf(0) }
    var refresh by remember { mutableStateOf(0) }
    var review by remember { mutableStateOf<String?>(null) }
    var selected by remember { mutableStateOf<ResultAttempt?>(null) }
    var categoryFilter by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(api,offset,refresh) {
        review = null
        selected = null
        categoryFilter = null
        history = null
        val loaded = api.history(offset)
        history = if (stillCurrent()) loaded else ResultResponse.Unavailable
    }
    if (focused != null) {
        Text(ksolText("New results", "नए परिणाम"), style = MaterialTheme.typography.titleMedium)
        TextButton(onClick = showAll) { Text(ksolText("All results", "सभी परिणाम")) }
    }
    OutlinedButton(onClick = { refresh++ }) { Text(ksolText("Refresh results", "परिणाम अपडेट करें")) }
    when(val result = history) {
        null -> CircularProgressIndicator()
        ResultResponse.Unavailable -> Text(ksolText("Result history could not be verified. Refresh to retry.", "परिणाम इतिहास सत्यापित नहीं हुआ। पुनः प्रयास करें।"))
        is ResultResponse.Ok -> {
            val visible = if (focused == null) result.value else {
                val verified = readyResults(result.value).keys.intersect(focused)
                if (verified.size < focused.size) {
                    Text(ksolText("Some results could not be verified on this page. Refresh or view all results.",
                        "इस पृष्ठ पर कुछ परिणाम सत्यापित नहीं हुए। फिर जाँचें या सभी परिणाम देखें।"))
                }
                result.value.filter { it.id in verified }
            }
            if (focused == null) {
                if (visible.isEmpty()) Text(ksolText("No results on this page.", "इस पृष्ठ पर परिणाम नहीं हैं।"))
                Text(ksolText("Results by examination category", "परीक्षा श्रेणीवार परिणाम"), style = MaterialTheme.typography.titleMedium)
                PerformanceSummary(visible,latest=false)
            }
            val groups = visible.groupBy { it.categoryKey() }
            if (focused == null && groups.size > 1) {
                var expanded by remember { mutableStateOf(false) }
                Box {
                    OutlinedButton(onClick = { expanded = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(categoryFilter?.let { groups[it]?.firstOrNull()?.category ?: "Category unavailable" } ?: "All categories on this page")
                    }
                    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        DropdownMenuItem(text = { Text(ksolText("All categories", "सभी श्रेणियाँ")) }, onClick = { categoryFilter = null; expanded = false })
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
                        Text(ksolText(attempt.title ?: attempt.titleHi ?: attempt.testId,attempt.titleHi ?: attempt.title ?: attempt.testId), style = MaterialTheme.typography.titleMedium)
                        Text(attempt.startedAt, style = MaterialTheme.typography.bodySmall)
                        Text(when(attempt.status) {
                            "submitted" -> ksolText("Submitted","जमा हुआ")
                            "expired" -> ksolText("Expired","समय समाप्त")
                            else -> ksolText("In progress","जारी")
                        })
                        val score = attempt.score
                        val total = attempt.total
                        if(score != null && total != null && attempt.status == "submitted") {
                            Text(ksolText("Score: ","अंक: ")+score+" / "+total, style = MaterialTheme.typography.titleLarge)
                            LinearProgressIndicator(progress = { (score / total).toFloat().coerceIn(0f,1f) }, modifier = Modifier.fillMaxWidth())
                            Text(ksolText("Percentage: ","प्रतिशत: ")+(kotlin.math.round(score / total * 10000.0) / 100.0)+"%", style = MaterialTheme.typography.labelMedium)
                        } else Text(ksolText("Verified score not available", "सत्यापित अंक उपलब्ध नहीं हैं"))
                        if (attempt.status == "in_progress" && resumeTest != null) {
                            OutlinedButton(onClick = { resumeTest(attempt.testId) }) {
                                Text(ksolText("Check & resume test","टेस्ट जाँचें और जारी रखें"))
                            }
                        }
                        if (attempt.status == "submitted" && score != null) {
                            Button(onClick = { review = attempt.id }) {
                                Text(ksolText("Review answers & save PDF", "उत्तर समीक्षा और PDF"))
                            }
                        }
                        if(attempt.status == "submitted") OutlinedButton(onClick = { selected = attempt }) {
                            Text(ksolText("View scorecard", "स्कोरकार्ड देखें"))
                        }
                    }
                }
            }
            }
            if (focused == null) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(onClick = { offset -= 50 }, enabled = offset >= 50) { Text(ksolText("Previous page", "पिछला पृष्ठ")) }
                TextButton(onClick = { offset += 50 }, enabled = result.value.size == 50 && offset < 100000) { Text(ksolText("Next page", "अगला पृष्ठ")) }
            }
        }
    }
    review?.let { id -> key(id) { ReviewDialog(api, id, exporter, stillCurrent) { review = null } } }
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
    var format by remember { mutableStateOf("pdf") }
    val savedText = ksolText("File saved.", "फ़ाइल सहेज दी गई।")
    val failedText = ksolText("File not saved.", "फ़ाइल नहीं सहेजी गई।")
    val replacedText = ksolText("Updated scorecard opened. Review it before saving.", "नया स्कोरकार्ड खुल गया है। सहेजने से पहले इसे जाँचें।")
    val changedText = ksolText("Check the current scorecard and try again.", "वर्तमान स्कोरकार्ड जाँचकर फिर प्रयास करें।")
    var refreshVersion by remember { mutableStateOf(0) }
    var replacedDuringExport by remember { mutableStateOf(false) }
    fun saveScorecard() {
        val native = exporter ?: return
        val expected = (version as? ResultResponse.Ok)?.value ?: return
        if(busy || page == null) return
        val requestedFormat = format
        val requestedPage = index
        busy = true; exportMessage = ""
        scope.launch {
            try {
                when(val response = api.pdf(attempt.id, expected)) {
                    ResultResponse.Unavailable -> {
                        page = null
                        index = 0
                        confirmExport = false
                        version = api.releasedVersion(attempt.id)
                        val current = (version as? ResultResponse.Ok)?.value
                        if (current != null && current != expected) {
                            version = null
                            replacedDuringExport = true
                            refreshVersion++
                        } else exportMessage = changedText
                    }
                    is ResultResponse.Ok -> {
                        val bytes = response.value
                        try {
                            val saved = suspendCancellableCoroutine<Boolean> { continuation ->
                                val callback = object : NativePdfExportCompletion {
                                    override fun finished(saved: Boolean) {
                                        if(continuation.isActive) continuation.resume(saved)
                                    }
                                }
                                when {
                                    requestedFormat == "pdf" -> native.export(bytes, callback)
                                    native is NativeScorecardImageExporter -> native.exportImage(bytes, requestedPage, requestedFormat, callback)
                                    else -> callback.finished(false)
                                }
                            }
                            exportMessage = if(saved) savedText else failedText
                        } finally { bytes.fill(0) }
                    }
                }
            } catch(e: CancellationException) { throw e }
              catch(_: Exception) { exportMessage = failedText }
            finally { busy = false }
        }
    }
    fun preview(target: Int) {
        val native = renderer ?: return
        val expected = (version as? ResultResponse.Ok)?.value ?: return
        if(busy || target < 0) return
        busy = true; error = false; page = null; exportMessage = ""
        scope.launch {
            try {
                val result = api.previewPage(attempt.id, expected, target) { bytes, number ->
                    native.render(bytes, number)?.takeIf { number in 0 until it.pageCount }
                }
                version = result.release
                index = result.index
                page = result.rendered
                error = result.rendered == null && (result.release as? ResultResponse.Ok)?.value != null
                if (result.rendered != null && (replacedDuringExport || (result.release as? ResultResponse.Ok)?.value != expected)) {
                    replacedDuringExport = false
                    exportMessage = replacedText
                }
            } catch(e: CancellationException) { throw e }
              catch(_: Exception) { error = true }
            finally { busy = false }
        }
    }
    var checkingRelease by remember { mutableStateOf(false) }
    var checksCompleted by remember { mutableStateOf(0) }
    var interrupted by remember { mutableStateOf(false) }
    LaunchedEffect(api,attempt.id,refreshVersion) {
        page = null
        index = 0
        confirmExport = false
        error = false
        exportMessage = ""
        version = null
        checkingRelease = true
        checksCompleted = 0
        interrupted = false
        try {
            val response = api.awaitRelease(attempt.id) { number, temporaryFailure ->
                checksCompleted = number
                interrupted = temporaryFailure
            }
            version = response
            if (response is ResultResponse.Ok && response.value != null) preview(0)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            version = ResultResponse.Unavailable
        } finally {
            checkingRelease = false
        }
    }
    Dialog(onDismissRequest = { if (!busy) close() }, properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(ksolText("Official scorecard", "आधिकारिक स्कोरकार्ड") + attempt.category?.let { " · $it" }.orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = close, enabled = !busy) { Text(ksolText("Close", "बंद करें")) }
                }
                if ((version as? ResultResponse.Ok)?.value == null && attempt.status == "submitted" &&
                    attempt.score != null && attempt.total != null) {
                    Text(ksolText("Score · ", "अंक · ") + attempt.score + " / " + attempt.total,
                        style = MaterialTheme.typography.titleLarge)
                }
                when(val status = version) {
                    null -> {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                        if (checksCompleted > 0) {
                            Text(if (interrupted) ksolText("Connection interrupted. Retrying automatically.",
                                "कनेक्शन में रुकावट है। ऐप फिर जाँच करेगा।")
                            else ksolText("Scorecard not released yet. Checking automatically.",
                                "स्कोरकार्ड अभी जारी नहीं हुआ है। ऐप फिर जाँच करेगा।"))
                            Text(ksolText("Checks completed · ", "पूरी हुई जाँच · ") + checksCompleted + " / 5",
                                style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    ResultResponse.Unavailable -> Text(ksolText("Publication could not be verified.", "प्रकाशन की पुष्टि नहीं हुई।"))
                    is ResultResponse.Ok -> {
                        val released = status.value
                        if(released == null) Text(ksolText("Scorecard not released. Check again later.",
                            "स्कोरकार्ड अभी जारी नहीं हुआ है। कुछ देर बाद फिर जाँचें।"))
                        else {
                            Text(ksolText("Released version: ", "जारी संस्करण: ")+released)
                            if(renderer == null) Text(ksolText("Native PDF preview is not connected yet.", "Native PDF पूर्वावलोकन अभी उपलब्ध नहीं है।"))
                            else if(page == null && !busy) Button(onClick = { preview(index) }) { Text(ksolText("Preview PDF", "PDF पूर्वावलोकन")) }
                        }
                    }
                }
                TextButton(enabled = !busy && !checkingRelease && version != null, onClick = { refreshVersion++ }) { Text(ksolText("Check current release", "वर्तमान जारी संस्करण देखें")) }
                if(busy) CircularProgressIndicator()
                if(error) Text(ksolText("Preview could not be authorized or rendered.", "पूर्वावलोकन की अनुमति या प्रदर्शन की पुष्टि नहीं हुई।"))
                page?.let { rendered ->
                    Image(rendered.bitmap,"Official scorecard page "+(index+1),
                        Modifier.weight(1f).fillMaxWidth(),contentScale = ContentScale.Fit)
                    Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(enabled = !busy && index > 0,onClick = { preview(index-1) }) { Text(ksolText("Previous", "पिछला")) }
                        Text((index+1).toString()+" / "+rendered.pageCount)
                        TextButton(enabled = !busy && index < rendered.pageCount-1,onClick = { preview(index+1) }) { Text(ksolText("Next", "अगला")) }
                    }
                }
                if(exporter == null) Text(ksolText("File export is not enabled.", "फाइल निर्यात सक्रिय नहीं है।"),style = MaterialTheme.typography.labelSmall)
                else if((version as? ResultResponse.Ok)?.value != null) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        val formats = if (exporter is NativeScorecardImageExporter) listOf("pdf","png","jpg") else listOf("pdf")
                        formats.forEach { option ->
                            OutlinedButton(modifier = Modifier.weight(1f), contentPadding = PaddingValues(4.dp),
                                enabled = !busy && page != null, onClick = { format = option; confirmExport = true }) {
                                Text(option.uppercase())
                            }
                        }
                    }
                    if(page == null && !busy && renderer != null) Text(ksolText("Preview the current released PDF before saving.", "सहेजने से पहले जारी PDF का पूर्वावलोकन देखें।"),style = MaterialTheme.typography.labelSmall)
                }
                if(exportMessage.isNotEmpty()) Text(exportMessage,style = MaterialTheme.typography.bodySmall)
            }
        }
    }
    if(confirmExport) AlertDialog(onDismissRequest = { confirmExport = false },
        title = { Text(ksolText("Save scorecard", "स्कोरकार्ड सहेजें") + " · " + format.uppercase()) },
        text = { Text((if (format == "pdf") ksolText("All pages.", "सभी पेज।")
            else ksolText("Page ${index + 1} only · 3840 px long edge.", "केवल पेज ${index + 1} · लंबी साइड 3840 पिक्सेल।")) +
            ksolText(" The file stays accessible after logout. Choose a private location.", " लॉगआउट के बाद भी फ़ाइल उपलब्ध रहेगी। निजी स्थान चुनें।")) },
        confirmButton = { TextButton(onClick = { confirmExport = false; saveScorecard() }) { Text(ksolText("Choose location", "स्थान चुनें")) } },
        dismissButton = { TextButton(onClick = { confirmExport = false }) { Text(ksolText("Cancel", "रद्द करें")) } })
}
