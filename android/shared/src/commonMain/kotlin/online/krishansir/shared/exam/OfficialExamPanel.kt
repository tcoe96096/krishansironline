package online.krishansir.shared.exam

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.auth.*
import online.krishansir.shared.catalog.*

/** Published metadata is public; only the authenticated, explicitly enabled server contract starts an attempt. */
@Composable
internal fun OfficialExamPanel(students:StudentSessionController?,
    factory:((VerifiedStudentSession)->ExamDraftClient)?,catalog:PublicCatalogClient?=null,
    allowStart:Boolean=false, filter:String="all", focusedTestId:String?=null, clearFocusedTest:()->Unit={},
    onLogin:(String)->Unit={}, onResults:()->Unit={}) {
    val auth = students?.state?.collectAsState()?.value
    var verified by remember(students) { mutableStateOf<VerifiedStudentSession?>(null) }
    var language by remember { mutableStateOf("en") }
    LaunchedEffect(students,auth) {
        verified=null
        if(students!=null && auth==StudentSessionState.SignedIn) {
            verified=students.verifiedSession()
            while(students.hasUnexpiredSession()) delay(500L)
            verified=null
        }
    }
    val session=verified
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
        FilterChip(language=="en",{language="en"},label={Text("English")})
        FilterChip(language=="hi",{language="hi"},label={Text("हिंदी")})
    }
    if(factory==null || session==null || session.isExpired()) {
        val signedIn=auth==StudentSessionState.SignedIn
        PublishedNativeTests(catalog,filter,language,focusedTestId,clearFocusedTest,
            enabled=!signedIn && students!=null,
            actionLabel=if(!signedIn && students!=null) "Start test" else "Start unavailable",
            onStart={onLogin(it.id)})
        if(factory==null) Text("Native official attempts are not enabled in this build.",style=MaterialTheme.typography.bodySmall)
        return
    }
    key(session) {
        val api=remember(session,factory) { factory(session) }
        DisposableEffect(api) { onDispose { api.close() } }
        val scope=rememberCoroutineScope()
        var attempts by remember { mutableStateOf<ExamRpcResult<List<ExamAttemptRef>>?>(null) }
        var refresh by remember { mutableStateOf(0) }
        var open by remember { mutableStateOf<ExamSyncController?>(null) }
        var opening by remember { mutableStateOf(false) }
        var error by remember { mutableStateOf(false) }
        var uncertain by remember { mutableStateOf(false) }
        var selected by remember { mutableStateOf<TestItem?>(null) }
        LaunchedEffect(api,refresh) { attempts=api.activeAttempts() }
        val result=attempts
        if(result is ExamRpcResult.Ok && result.value.isNotEmpty()) {
            Text("Resume examination",style=MaterialTheme.typography.titleMedium)
            result.value.forEach { attempt ->
                OutlinedButton(enabled=!opening&&open==null,onClick={
                    opening=true;error=false
                    scope.launch {
                        try { open=ExamSyncController.resumeFromServer(api,attempt,language);error=open==null }
                        finally { opening=false }
                    }
                },modifier=Modifier.fillMaxWidth()) { Text("Resume "+attempt.testId) }
            }
        } else if(result!=null && result !is ExamRpcResult.Ok) {
            Text("Could not verify your attempts.")
            TextButton(onClick={refresh++}) { Text("Retry") }
        }
        if(error) Text("Attempt unavailable or deadline passed. Check your results in the Results tab.")
        if(uncertain) Text("Start could not be confirmed. Reopen the existing attempt if available; do not start again.",color=MaterialTheme.colorScheme.error)
        PublishedNativeTests(catalog,filter,language,focusedTestId,clearFocusedTest,
            enabled=allowStart&&!opening&&!uncertain&&open==null&&result is ExamRpcResult.Ok,
            actionLabel=if(allowStart) "Start test" else "Start unavailable",
            onStart={selected=it})
        selected?.let { test ->
            AlertDialog(onDismissRequest={selected=null},title={Text("Start official examination?")},
                text={Text((if(language=="hi") test.titleHi else test.titleEn)+"\n\nThe server timer starts immediately. Attempt limits apply.")},
                confirmButton={TextButton(onClick={
                    selected=null;opening=true;error=false
                    scope.launch {
                        try { open=ExamSyncController.startFromServer(api,test.id,language)
                            uncertain=open==null
                            if(uncertain) refresh++
                        } finally { opening=false }
                    }
                }) { Text("Start") }},dismissButton={TextButton(onClick={selected=null}) { Text("Cancel") }})
        }
        open?.let { exam -> OfficialExamDialog(exam, close={ open=null;refresh++ }, onResults={ open=null;onResults() }) }
    }
}

private fun matchesTest(test:TestItem, filter:String):Boolean {
    if(filter=="all") return true
    if(filter=="school" || filter=="competitive") return test.audience==filter
    if(test.audience!="competitive") return false
    fun normalized(value:String)=value.lowercase().filter { it.isLetterOrDigit() }
    val target=normalized(test.targetExam.orEmpty())
    val wanted=normalized(filter)
    if(target==wanted) return true
    return when(filter) {
        "htet","ctet","ssc","railways","banking","haryana-cet" -> target.startsWith(wanted)
        "ugc-net-political-science","ugc-net-education" -> target=="ugcnet" &&
            normalized(test.subject)==wanted.removePrefix("ugcnet")
        else -> false
    }
}

@Composable
private fun PublishedNativeTests(catalog:PublicCatalogClient?, filter:String, language:String,
    focusedTestId:String?, clearFocusedTest:()->Unit, enabled:Boolean, actionLabel:String, onStart:(TestItem)->Unit) {
    if (focusedTestId != null) {
        var result by remember(catalog, focusedTestId) { mutableStateOf<CatalogResult<TestItem>?>(null) }
        var retry by remember(focusedTestId) { mutableStateOf(0) }
        LaunchedEffect(catalog, focusedTestId, retry) {
            result = catalog?.publishedTest(focusedTestId) ?: CatalogResult.Unavailable
        }
        TextButton(onClick=clearFocusedTest) { Text(if(language=="hi") "‹ सभी टेस्ट" else "‹ All tests") }
        when(val data=result) {
            null -> LinearProgressIndicator(Modifier.fillMaxWidth())
            CatalogResult.Unavailable -> {
                Text("Could not verify the selected test.")
                TextButton(onClick={retry++}) { Text("Retry") }
            }
            is CatalogResult.Loaded -> {
                val item=data.items.singleOrNull()
                if(item==null) Text("This test is no longer published.")
                else PublishedTestCard(item,language,enabled,actionLabel,onStart)
            }
        }
        return
    }
    var items by remember(catalog) { mutableStateOf<List<TestItem>>(emptyList()) }
    var loaded by remember(catalog) { mutableStateOf(false) }
    var failed by remember(catalog) { mutableStateOf(false) }
    var more by remember(catalog) { mutableStateOf(false) }
    var offset by remember(catalog) { mutableStateOf(0) }
    var retry by remember { mutableStateOf(0) }
    var search by remember(filter) { mutableStateOf("") }
    LaunchedEffect(catalog,offset,retry) {
        if(catalog==null) { failed=true;return@LaunchedEffect }
        failed=false
        when(val response=catalog.tests(offset)) {
            is CatalogResult.Loaded -> {
                items=if(offset==0) response.items else (items+response.items).distinctBy { it.id }
                more=response.items.size==50
                loaded=true
            }
            CatalogResult.Unavailable -> failed=true
        }
    }
    Text(if(language=="hi") "प्रकाशित टेस्ट" else "Published tests",style=MaterialTheme.typography.titleMedium)
    OutlinedTextField(value=search,onValueChange={search=it},singleLine=true,modifier=Modifier.fillMaxWidth(),
        label={Text(if(language=="hi") "टेस्ट खोजें" else "Search tests")})
    val visible=items.filter { matchesTest(it,filter) && (it.titleEn.contains(search,true) || it.titleHi.contains(search,true) || it.subject.contains(search,true)) }
    if(loaded) TextButton(onClick={offset=0;retry++;more=false}) { Text(if(language=="hi") "सूची अपडेट करें" else "Refresh tests") }
    if(failed) {
        Text("Test catalogue unavailable.")
        TextButton(onClick={retry++}) { Text("Retry") }
    } else if(!loaded) LinearProgressIndicator(Modifier.fillMaxWidth())
    else if(visible.isEmpty()&&!more) Text(if(language=="hi") "कोई प्रकाशित टेस्ट नहीं है।" else "No matching published tests.")
    visible.forEach { test -> PublishedTestCard(test,language,enabled,actionLabel,onStart) }
    if(more && !failed) OutlinedButton(onClick={offset+=50;more=false},modifier=Modifier.fillMaxWidth()) { Text("More tests") }
}

@Composable
private fun PublishedTestCard(test:TestItem, language:String, enabled:Boolean, actionLabel:String, onStart:(TestItem)->Unit) {
        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                Text(if(language=="hi") test.titleHi else test.titleEn,style=MaterialTheme.typography.titleSmall)
                Text((if(test.audience=="school") "Class "+test.classLevel else test.targetExam.orEmpty())+" · "+test.subject,
                    style=MaterialTheme.typography.bodySmall)
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    Text(test.durationMinutes.toString()+" min · "+test.totalMarks+" marks",Modifier.weight(1f),style=MaterialTheme.typography.labelSmall)
                    Button(enabled=enabled,onClick={onStart(test)}) { Text(actionLabel) }
                }
            }
        }
}

@Composable
private fun OfficialExamDialog(exam:ExamSyncController,close:()->Unit,onResults:()->Unit) {
    val state by exam.state.collectAsState()
    val scope=rememberCoroutineScope()
    var position by remember(exam) { mutableStateOf(0) }
    var busy by remember(exam) { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var exit by remember { mutableStateOf(false) }
    var countdown by remember(exam) { mutableStateOf(exam.countdownSeconds()) }
    val editable=state.phase==DraftSync.Ready && countdown>0 && !busy
    LaunchedEffect(exam) {
        while (true) {
            countdown = exam.countdownSeconds()
            if (countdown == 0L || exam.state.value.phase == DraftSync.Confirmed) break
            delay(250L)
        }
    }
    // A failed save can happen long before the deadline. Restart read-only polling
    // at expiry so the minute-based server worker can return its authoritative result.
    val needsReconciliation = state.phase in setOf(DraftSync.Conflict, DraftSync.Unavailable, DraftSync.AwaitingServer)
    val deadlineReached = countdown == 0L
    LaunchedEffect(exam, needsReconciliation, deadlineReached) {
        if (needsReconciliation) {
            val checks = if (deadlineReached) 12 else 6
            repeat(checks) {
                if (exam.reconcile()) return@LaunchedEffect
                delay(10000L)
            }
        }
    }
    fun answer(option:Int?) {
        if(!editable) return
        val index=position
        busy=true
        scope.launch {
            try { if(exam.answer(index,option)) exam.autosave() }
            finally { busy=false }
        }
    }
    LaunchedEffect(exam) {
        while(true) {
            exam.tick()
            if(exam.state.value.phase==DraftSync.Confirmed) break
            delay(500L)
        }
    }
    LaunchedEffect(editable) { if (!editable) confirm = false }
    Dialog(onDismissRequest={if(!busy && state.phase!=DraftSync.Finalizing) exit=true},
        properties=DialogProperties(usePlatformDefaultWidth=false, dismissOnClickOutside=false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(14.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    Text("KSOL Examination",Modifier.weight(1f),style=MaterialTheme.typography.titleMedium)
                    val left=countdown
                    Surface(color=if(left<=60L) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer,
                        shape=MaterialTheme.shapes.small) {
                        Text((left/60).toString().padStart(2,'0')+":"+(left%60).toString().padStart(2,'0'),
                            Modifier.padding(horizontal=10.dp,vertical=6.dp),style=MaterialTheme.typography.titleMedium)
                    }
                }
                Text(when(state.phase) {
                    DraftSync.Ready -> if (busy) "Saving answers…" else if (state.answersAcknowledged) "Answers saved" else "Answer not yet confirmed"
                    DraftSync.Saving -> "Saving answers…"
                    DraftSync.Confirmed -> "Result confirmed"
                    DraftSync.Finalizing -> "Submitting test…"
                    else -> "Checking server status"
                }, style=MaterialTheme.typography.labelMedium, color=MaterialTheme.colorScheme.onSurfaceVariant)
                if(countdown==0L && state.phase!=DraftSync.Confirmed)
                    Text("Time ended. Answers are locked; awaiting the official server result.",color=MaterialTheme.colorScheme.error)
                if(state.phase==DraftSync.Confirmed) {
                    val result=state.result
                    Text(if(result?.status=="submitted") "Examination completed" else "Server confirmed: "+result?.status)
                    if(result?.status=="submitted" && result.score!=null && result.total!=null)
                        Text("Score: "+result.score+" / "+result.total)
                    else Text("No verified score is available for this terminal status. Check your Results tab.")
                    Button(onClick=onResults, modifier=Modifier.fillMaxWidth()) { Text("My results & scorecards") }
                    OutlinedButton(onClick=close, modifier=Modifier.fillMaxWidth()) { Text("Back to tests") }
                } else {
                    val question=exam.questions[position]
                    Text("Question "+(position+1)+" / "+exam.questions.size+" · "+state.answers.size+" answered")
                    LinearProgressIndicator(progress={state.answers.size.toFloat()/exam.questions.size},modifier=Modifier.fillMaxWidth())
                    key(position) {
                        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                            question.passage?.let { passage ->
                                OutlinedCard(Modifier.fillMaxWidth()) {
                                    Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                                        passage.split("\n\n").forEach { paragraph ->
                                            Text(paragraph,style=MaterialTheme.typography.bodyMedium)
                                        }
                                    }
                                }
                            }
                            Text(question.prompt,style=MaterialTheme.typography.titleLarge)
                            Column(Modifier.selectableGroup()) {
                                question.options.forEachIndexed { i,option ->
                                    Row(Modifier.fillMaxWidth().selectable(selected=state.answers[position]==i,enabled=editable,
                                        role=Role.RadioButton,onClick={answer(i)}).padding(vertical=6.dp),verticalAlignment=Alignment.CenterVertically) {
                                        RadioButton(selected=state.answers[position]==i,onClick=null,enabled=editable)
                                        Spacer(Modifier.width(8.dp));Text(option)
                                    }
                                }
                            }
                            TextButton(enabled=editable,onClick={answer(null)}) { Text("Clear response") }
                        }
                    }
                    if(state.phase in setOf(DraftSync.Conflict,DraftSync.Unavailable,DraftSync.AwaitingServer)) {
                        Text(if(deadlineReached) "Time ended. Checking the server for your official result. You can also check manually or open Results." else "Answers locked. Reopen the saved draft or check server status. The timer continues.",color=MaterialTheme.colorScheme.error)
                        OutlinedButton(enabled=!busy,onClick={
                            busy=true
                            scope.launch { try { exam.reconcile() } finally { busy=false } }
                        }) { Text("Check server status") }
                    }
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(enabled=editable&&position>0,onClick={position--},modifier=Modifier.weight(1f)) { Text("Previous") }
                        Button(enabled=editable&&position<exam.questions.lastIndex,onClick={position++},modifier=Modifier.weight(1f)) { Text("Next") }
                    }
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                        TextButton(enabled=!busy&&state.phase!=DraftSync.Finalizing,onClick={exit=true}) { Text("Exit") }
                        Button(enabled=editable,onClick={confirm=true}) { Text("Submit test") }
                    }
                }
            }
        }
    }
    if(confirm && editable) AlertDialog(onDismissRequest={confirm=false},title={Text("Submit official test?")},
        text={Text("Your attempt will be finalized by the server. You cannot change answers after submission.")},
        confirmButton={TextButton(onClick={
            confirm=false;busy=true
            scope.launch { try { exam.finish() } finally { busy=false } }
        }) { Text("Submit") }},dismissButton={TextButton(onClick={confirm=false}) { Text("Continue") }})
    if(exit) AlertDialog(onDismissRequest={exit=false},title={Text("Leave examination?")},
        text={Text("The server deadline continues. Only acknowledged answers are retained.")},
        confirmButton={TextButton(enabled=!busy&&state.phase!=DraftSync.Finalizing,onClick={exit=false;close()}) { Text("Leave") }},dismissButton={TextButton(onClick={exit=false}) { Text("Stay") }})
}
