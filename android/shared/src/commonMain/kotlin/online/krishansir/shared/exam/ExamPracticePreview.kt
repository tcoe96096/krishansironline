package online.krishansir.shared.exam

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.delay
import io.ktor.http.encodeURLParameter
import online.krishansir.shared.catalog.*
import kotlin.time.Duration.Companion.seconds

private val demoQuestions = listOf(
    ExamQuestion("demo1", "Which organ makes laws?", listOf("Legislature","Executive","Judiciary","Election Commission")),
    ExamQuestion("demo2", "What helps the reader identify the main idea?", listOf("Only the page number","The central message","The font size","The margin"),
        "A library provides books to learners. Reading regularly helps learners understand new ideas and develop vocabulary."),
    ExamQuestion("demo3", "Which habit is described in the passage?", listOf("Reading regularly","Avoiding books","Skipping lessons","Counting pages"),
        "A library provides books to learners. Reading regularly helps learners understand new ideas and develop vocabulary.")
)

@Composable
internal fun ExamPracticePreview(catalog: PublicCatalogClient?) {
    var open by remember { mutableStateOf(false) }
    var result by remember(catalog) { mutableStateOf<CatalogResult<TestItem>?>(null) }
    var retry by remember { mutableStateOf(0) }
    var offset by remember { mutableStateOf(0) }
    val uri = LocalUriHandler.current
    var linkError by remember { mutableStateOf(false) }
    LaunchedEffect(catalog, retry, offset, open) {
        if (catalog == null || open) return@LaunchedEffect
        result = null
        while (true) {
            result = catalog.tests(offset)
            delay(120000L)
        }
    }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Practice interface demo", style = MaterialTheme.typography.titleMedium)
            Text("Three sample questions · 2 minutes · No official attempt or result")
            Button(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) { Text("Open offline demo") }
        }
    }
    if(catalog == null) Text("Live examinations are not connected.")
    else when(val data = result) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            Text("Published tests are unavailable.")
            OutlinedButton(onClick = { retry++ }) { Text("Retry") }
        }
        is CatalogResult.Loaded -> {
            Text("Published tests · page " + (offset/50+1), style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = offset > 0, onClick = { offset -= 50 }) { Text("Previous") }
                OutlinedButton(enabled = data.items.size == 50 && offset < 100000, onClick = { offset += 50 }) { Text("Next") }
                TextButton(onClick = { retry++ }) { Text("Refresh") }
            }
            OutlinedButton(onClick = { linkError = runCatching { uri.openUri("https://krishansir.online/online-tests/") }.isFailure }, modifier = Modifier.fillMaxWidth()) { Text("Open official website tests") }
            if (linkError) Text("Could not open the website.")
            if(data.items.isEmpty()) Text("No published tests.")
            data.items.forEach { test ->
                OutlinedCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(test.titleEn, style = MaterialTheme.typography.titleMedium)
                        Text((if(test.audience == "school") "Class "+test.classLevel else test.targetExam.orEmpty())+" · "+test.subject)
                        Text(test.durationMinutes.toString()+" minutes · "+test.totalMarks+" marks")
                        Text("Official attempts use the existing website login, timer and submission rules.", style = MaterialTheme.typography.labelSmall)
                        OutlinedButton(onClick = {
                            linkError = runCatching {
                                uri.openUri("https://krishansir.online/online-tests/?testId=" + test.id.encodeURLParameter())
                            }.isFailure
                        }, modifier = Modifier.fillMaxWidth()) { Text("Open this official test") }
                    }
                }
            }
        }
    }
    if(open) OfflineExamDialog { open = false }
}

@Composable
private fun OfflineExamDialog(close: () -> Unit) {
    val exam = remember { ExamSession("offline-demo", demoQuestions, 120.seconds) }
    var snapshot by remember { mutableStateOf(exam.answers()) }
    var position by remember { mutableStateOf(exam.index) }
    var remaining by remember { mutableStateOf(exam.remainingSeconds()) }
    var done by remember { mutableStateOf(false) }
    var expired by remember { mutableStateOf(false) }
    var confirmExit by remember { mutableStateOf(false) }
    var confirmFinish by remember { mutableStateOf(false) }
    fun sync() {
        exam.tick()
        remaining = exam.remainingSeconds()
        position = exam.index
        snapshot = exam.answers()
        if (exam.phase == ExamPhase.ExpiryPending) {
            expired = true; done = true; confirmFinish = false; confirmExit = false
        }
    }
    LaunchedEffect(exam) {
        while(!done) { sync(); delay(250L) }
    }
    Dialog(onDismissRequest = { if(done) close() else confirmExit = true },
        properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("KSOL practice demo", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    Text((remaining / 60).toString().padStart(2,'0')+":"+(remaining%60).toString().padStart(2,'0'),
                        color = if(remaining <= 30) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                }
                Text("Offline demonstration · not an official exam", style = MaterialTheme.typography.labelSmall)
                if(done) {
                    Text(if(expired) "Demo time ended" else "Demo finished", style = MaterialTheme.typography.headlineSmall)
                    Text("Answered: "+snapshot.size+" / "+exam.questions.size)
                    Text("No answers were sent to KSOL. No official score or result was created.")
                    Button(onClick = close, modifier = Modifier.fillMaxWidth()) { Text("Close demo") }
                } else {
                    val question = exam.questions[position]
                    Text("Question "+(position+1)+" of "+exam.questions.size+" · "+snapshot.size+" answered")
                    LinearProgressIndicator(progress = { snapshot.size.toFloat()/exam.questions.size }, modifier = Modifier.fillMaxWidth())
                    key(position) {
                        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            question.passage?.let { passage ->
                                OutlinedCard(Modifier.fillMaxWidth()) { Text(passage, Modifier.padding(12.dp)) }
                            }
                            Text(question.prompt, style = MaterialTheme.typography.titleLarge)
                            Column(Modifier.selectableGroup()) {
                                question.options.forEachIndexed { index, option ->
                                    Row(Modifier.fillMaxWidth().selectable(selected = snapshot[position] == index,
                                        onClick = { exam.choose(index); sync() }, role = Role.RadioButton).padding(vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically) {
                                        RadioButton(selected = snapshot[position] == index, onClick = null)
                                        Spacer(Modifier.width(8.dp))
                                        Text(option)
                                    }
                                }
                            }
                            TextButton(onClick = { exam.choose(null); sync() }) { Text("Clear response") }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        exam.questions.indices.forEach { index ->
                            FilterChip(selected = position == index, onClick = { exam.moveTo(index); sync() },
                                label = { Text((index+1).toString()+if(index in snapshot) " ✓" else "") })
                        }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { exam.moveTo(position-1); sync() }, enabled = position > 0,
                            modifier = Modifier.weight(1f)) { Text("Previous") }
                        Button(onClick = { exam.moveTo(position+1); sync() }, enabled = position < exam.questions.lastIndex,
                            modifier = Modifier.weight(1f)) { Text("Next") }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(onClick = { confirmExit = true }) { Text("Exit") }
                        Button(onClick = { sync(); if(!done) confirmFinish = true }) { Text("Finish demo") }
                    }
                }
            }
        }
    }
    if(confirmFinish && !done) AlertDialog(onDismissRequest = { confirmFinish = false },
        title = { Text("Finish this offline demo?") },
        text = { Text("Answered "+snapshot.size+" of "+exam.questions.size+". No official result will be generated.") },
        confirmButton = { TextButton(onClick = {
            sync()
            if(!done && exam.beginSubmission() != null) done = true
            confirmFinish = false
        }) { Text("Finish") } }, dismissButton = { TextButton(onClick = { confirmFinish = false }) { Text("Continue") } })
    if(confirmExit && !done) AlertDialog(onDismissRequest = { confirmExit = false },
        title = { Text("Exit demo?") }, text = { Text("Local practice responses will be discarded.") },
        confirmButton = { TextButton(onClick = close) { Text("Exit") } },
        dismissButton = { TextButton(onClick = { confirmExit = false }) { Text("Continue") } })
}
