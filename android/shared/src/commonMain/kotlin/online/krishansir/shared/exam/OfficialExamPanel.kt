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

/** Optional isolated integration. New starts require a separate explicit gate. */
@Composable
internal fun OfficialExamPanel(students:StudentSessionController?,
    factory:((VerifiedStudentSession)->ExamDraftClient)?,catalog:PublicCatalogClient?=null,allowStart:Boolean=false) {
    if(students==null || factory==null) return
    val auth by students.state.collectAsState()
    var verified by remember(students) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(students,auth) {
        verified=null
        if(auth==StudentSessionState.SignedIn) {
            verified=students.verifiedSession()
            while(students.hasUnexpiredSession()) delay(500L)
            verified=null
        }
    }
    val session=verified
    if(auth!=StudentSessionState.SignedIn || session==null || session.isExpired()) {
        Text("Sign in to view your existing official attempts.")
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
        var language by remember { mutableStateOf("en") }
        LaunchedEffect(api,refresh) { attempts=null; attempts=api.activeAttempts() }
        Text("Resume existing official exam",style=MaterialTheme.typography.titleLarge)
        Text(if(allowStart) "The server enforces eligibility and attempt limits. Time continues when you leave." else "New official attempts are not enabled in this build. Server time continues when you leave.")
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            FilterChip(selected=language=="en",onClick={language="en"},enabled=!opening,label={Text("English")})
            FilterChip(selected=language=="hi",onClick={language="hi"},enabled=!opening,label={Text("हिंदी")})
        }
        when(val result=attempts) {
            null -> CircularProgressIndicator()
            is ExamRpcResult.Ok -> {
                if(result.value.isEmpty()) Text("No in-progress attempts found.")
                result.value.forEach { attempt ->
                    OutlinedButton(enabled=!opening,onClick={
                        opening=true;error=false
                        scope.launch {
                            try {
                                open=ExamSyncController.resumeFromServer(api,attempt,language)
                                error=open==null
                            } finally { opening=false }
                        }
                    },modifier=Modifier.fillMaxWidth()) { Text("Resume "+attempt.testId) }
                }
            }
            else -> Text("Could not verify your attempts.")
        }
        if(error) Text("Snapshot unavailable or deadline passed. Check your results on the website.")
        TextButton(enabled=!opening,onClick={refresh++}) { Text("Refresh attempts") }
        if(allowStart && catalog!=null) {
            var tests by remember(catalog) { mutableStateOf<CatalogResult<TestItem>?>(null) }
            var selected by remember { mutableStateOf<TestItem?>(null) }
            var uncertain by remember { mutableStateOf(false) }
            LaunchedEffect(catalog,refresh) { tests=null;tests=catalog.tests() }
            Text("Start a published test",style=MaterialTheme.typography.titleMedium)
            when(val list=tests) {
                null -> CircularProgressIndicator()
                CatalogResult.Unavailable -> Text("Test catalogue unavailable.")
                is CatalogResult.Loaded -> list.items.forEach { test ->
                    OutlinedButton(enabled=!opening&&!uncertain&&open==null,onClick={selected=test},modifier=Modifier.fillMaxWidth()) {
                        Text((if(language=="hi") test.titleHi else test.titleEn)+" · "+test.durationMinutes+" min")
                    }
                }
            }
            if(uncertain) Text("Start could not be confirmed. Refresh attempts or check the website before starting again.",color=MaterialTheme.colorScheme.error)
            selected?.let { test ->
                AlertDialog(onDismissRequest={selected=null},title={Text("Start official examination?")},
                    text={Text("The server timer may begin immediately. Attempt limits apply.")},
                    confirmButton={TextButton(onClick={
                        selected=null;opening=true;error=false
                        scope.launch {
                            try {
                                open=ExamSyncController.startFromServer(api,test.id,language)
                                uncertain=open==null
                                if(uncertain) refresh++
                            } finally { opening=false }
                        }
                    }) { Text("Start") }},dismissButton={TextButton(onClick={selected=null}) { Text("Cancel") }})
            }
        }
        open?.let { exam -> OfficialExamDialog(exam) { open=null;refresh++ } }
    }
}

@Composable
private fun OfficialExamDialog(exam:ExamSyncController,close:()->Unit) {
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
    // Only read the terminal record after an uncertain outcome; never replay a submit.
    val needsReconciliation = state.phase in setOf(DraftSync.Conflict, DraftSync.Unavailable, DraftSync.AwaitingServer)
    LaunchedEffect(exam, needsReconciliation) {
        if (needsReconciliation) repeat(6) {
            delay(10000L)
            if (exam.reconcile()) return@LaunchedEffect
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
                Text("Server draft revision "+state.acknowledgedRevision+" · "+state.phase.name)
                if(countdown==0L && state.phase!=DraftSync.Confirmed)
                    Text("Time ended. Answers are locked; awaiting the official server result.",color=MaterialTheme.colorScheme.error)
                if(state.phase==DraftSync.Confirmed) {
                    val result=state.result
                    Text("Server confirmed: "+result?.status)
                    if(result?.status=="submitted" && result.score!=null && result.total!=null)
                        Text("Score: "+result.score+" / "+result.total)
                    else Text("No verified score is available for this terminal status. Check official results on the website.")
                    Button(onClick=close) { Text("Close") }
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
                        Text("Answers locked. Checking the server result periodically for up to six checks. You can also check manually or reopen from the saved draft.",color=MaterialTheme.colorScheme.error)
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
