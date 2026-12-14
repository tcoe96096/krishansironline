package online.krishansir.shared.exam

import online.krishansir.shared.LocalKsolLanguage

import online.krishansir.shared.ksolText
import online.krishansir.shared.study.BookmarkAction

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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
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
    var language by LocalKsolLanguage.current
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
        if(factory==null) Text(ksolText("Native official attempts are not enabled in this build.", "इस बिल्ड में आधिकारिक Native परीक्षा प्रयास सक्रिय नहीं हैं।"),style=MaterialTheme.typography.bodySmall)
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
        var checkingAttempt by remember { mutableStateOf<ExamAttemptRef?>(null) }
        var terminalResult by remember { mutableStateOf<ServerExamResult?>(null) }
        var checkFailed by remember { mutableStateOf(false) }
        LaunchedEffect(api,refresh) {
            attempts=null
            attempts=api.activeAttempts()
        }
        val result=attempts
        val active=(result as? ExamRpcResult.Ok)?.value.orEmpty()
        fun resumeExisting(attempt: ExamAttemptRef) {
            if(opening || open != null) return
            uncertain=false
            opening=true;error=false;terminalResult=null;checkingAttempt=null;checkFailed=false
            scope.launch {
                try {
                    open=ExamSyncController.resumeFromServer(api,attempt,language)
                    if(open==null) {
                        checkingAttempt=attempt
                        val status=api.terminalStatus(attempt)
                        if(status is ExamRpcResult.Ok) terminalResult=status.value
                        else checkFailed=true
                    }
                } finally { opening=false }
            }
        }
        if(active.isNotEmpty()) {
            Text(ksolText("Resume examination", "परीक्षा जारी रखें"),style=MaterialTheme.typography.titleMedium)
            active.sortedByDescending { it.testId == focusedTestId }.forEach { attempt ->
                OutlinedButton(enabled=!opening&&open==null,onClick={resumeExisting(attempt)},
                    modifier=Modifier.fillMaxWidth()) { Text(ksolText("Resume examination","परीक्षा जारी रखें")+" · "+attempt.testId) }
            }
        } else if(result!=null && result !is ExamRpcResult.Ok) {
            Text(ksolText("Could not verify your attempts.", "आपके परीक्षा प्रयास सत्यापित नहीं हो सके।"))
            TextButton(onClick={refresh++}) { Text(ksolText("Retry", "पुनः प्रयास")) }
        }
        val pendingAttempt=checkingAttempt
        if(pendingAttempt!=null && terminalResult==null) {
            LaunchedEffect(api,pendingAttempt) {
                repeat(12) {
                    delay(10000L)
                    val status=api.terminalStatus(pendingAttempt)
                    if(status is ExamRpcResult.Ok) {
                        checkFailed=false
                        if(status.value!=null){terminalResult=status.value;refresh++;return@LaunchedEffect}
                    } else checkFailed=true
                }
            }
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    Text(ksolText("Existing attempt status","मौजूदा प्रयास की स्थिति"),style=MaterialTheme.typography.titleMedium)
                    Text(if(checkFailed)ksolText("Server status unavailable. No new attempt has been requested.","सर्वर स्थिति उपलब्ध नहीं है। नया प्रयास नहीं माँगा गया है।")
                        else ksolText("The saved attempt could not be reopened. The server has not yet confirmed a final result.","सुरक्षित प्रयास नहीं खुल सका। सर्वर ने अभी अंतिम परिणाम की पुष्टि नहीं की है।"))
                    TextButton(enabled=!opening,onClick={
                        opening=true
                        scope.launch {
                            try {
                                val status=api.terminalStatus(pendingAttempt)
                                if(status is ExamRpcResult.Ok){terminalResult=status.value;checkFailed=false;if(status.value!=null)refresh++}
                                else checkFailed=true
                            }finally{opening=false}
                        }
                    }){Text(ksolText("Check server status","सर्वर स्थिति देखें"))}
                    TextButton(onClick=onResults){Text(ksolText("Open results","परिणाम खोलें"))}
                }
            }
        }
        terminalResult?.let { confirmed ->
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    Text(ksolText("Server-confirmed examination status","सर्वर द्वारा पुष्ट परीक्षा स्थिति"),style=MaterialTheme.typography.titleMedium)
                    Text(if(confirmed.status=="submitted")ksolText("Submitted","जमा हो गई")else ksolText("Expired","समय समाप्त"))
                    if(confirmed.status=="submitted"&&confirmed.score!=null&&confirmed.total!=null)
                        Text(ksolText("Score: ","अंक: ")+confirmed.score+" / "+confirmed.total,style=MaterialTheme.typography.headlineSmall)
                    else Text(ksolText("No verified score available.","सत्यापित अंक उपलब्ध नहीं हैं।"))
                    Button(onClick=onResults,modifier=Modifier.fillMaxWidth()){Text(ksolText("My results & scorecards","मेरे परिणाम एवं स्कोरकार्ड"))}
                    TextButton(onClick={terminalResult=null;checkingAttempt=null;refresh++}){Text(ksolText("Close","बंद करें"))}
                }
            }
        }
        if(error) Text(ksolText("Attempt unavailable or deadline passed. Check your results in the Results tab.", "प्रयास अनुपलब्ध है या समय समाप्त हुआ। परिणाम टैब देखें।"))
        if(uncertain) Text(ksolText("Start could not be confirmed. Reopen the existing attempt if available; do not start again.", "परीक्षा शुरू होने की पुष्टि नहीं हुई। मौजूदा प्रयास उपलब्ध हो तो उसे खोलें; नया प्रयास शुरू न करें।"),color=MaterialTheme.colorScheme.error)
        PublishedNativeTests(catalog,filter,language,focusedTestId,clearFocusedTest,
            enabled=allowStart&&!opening&&!uncertain&&open==null&&checkingAttempt==null&&result is ExamRpcResult.Ok,
            actionLabel=if(allowStart) ksolText("Start test","टेस्ट शुरू करें") else ksolText("Start unavailable","प्रारंभ अनुपलब्ध"),
            activeIds=active.map { it.testId }.toSet(),
            canResume=!opening && open==null,
            onStart={ test ->
                val existing=active.firstOrNull { it.testId==test.id }
                if(existing!=null) resumeExisting(existing)
                else if(allowStart && !opening && !uncertain && open==null && result is ExamRpcResult.Ok) selected=test
            })
        selected?.let { test ->
            AlertDialog(onDismissRequest={selected=null},title={Text(ksolText("Start official examination?", "आधिकारिक परीक्षा शुरू करें?"))},
                text={Text((if(language=="hi") test.titleHi else test.titleEn)+"\n\n"+ksolText("The server timer starts immediately. Attempt limits apply.","सर्वर टाइमर तुरंत शुरू होगा। प्रयास सीमा लागू है।"))},
                confirmButton={TextButton(onClick={
                    selected=null;opening=true;error=false
                    scope.launch {
                        try { open=ExamSyncController.startFromServer(api,test.id,language)
                            uncertain=open==null
                            if(uncertain) refresh++
                        } finally { opening=false }
                    }
                }) { Text(ksolText("Start", "शुरू करें")) }},dismissButton={TextButton(onClick={selected=null}) { Text(ksolText("Cancel", "रद्द करें")) }})
        }
        open?.let { exam -> OfficialExamDialog(exam, restored={ if(open===exam) open=it }, close={ open=null;attempts=null;refresh++ }, onResults={ open=null;onResults() }) }
    }
}

private fun matchesTest(test:TestItem, filter:String):Boolean {
    if(filter=="all") return true
    if(filter.startsWith("class-")) return test.audience=="school" &&
        test.classLevel.toString()==filter.removePrefix("class-")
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
    focusedTestId:String?, clearFocusedTest:()->Unit, enabled:Boolean, actionLabel:String, activeIds:Set<String> = emptySet(), canResume:Boolean=false, onStart:(TestItem)->Unit) {
    @Composable fun card(item: TestItem) {
        val resume = item.id in activeIds
        PublishedTestCard(item,language,if(resume) canResume else enabled,
            if(resume) ksolText("Resume","जारी रखें") else actionLabel,onStart)
    }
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
                Text(ksolText("Could not verify the selected test.", "चयनित टेस्ट सत्यापित नहीं हो सका।"))
                TextButton(onClick={retry++}) { Text(ksolText("Retry", "पुनः प्रयास")) }
            }
            is CatalogResult.Loaded -> {
                val item=data.items.singleOrNull()
                if(item==null) Text(ksolText("This test is no longer published.", "यह टेस्ट अब प्रकाशित नहीं है।"))
                else card(item)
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
        Text(ksolText("Test catalogue unavailable.", "टेस्ट सूची अनुपलब्ध है।"))
        TextButton(onClick={retry++}) { Text(ksolText("Retry", "पुनः प्रयास")) }
    } else if(!loaded) LinearProgressIndicator(Modifier.fillMaxWidth())
    else if(visible.isEmpty()&&!more) Text(if(language=="hi") "कोई प्रकाशित टेस्ट नहीं है।" else "No matching published tests.")
    visible.forEach { test -> card(test) }
    if(more && !failed) OutlinedButton(onClick={offset+=50;more=false},modifier=Modifier.fillMaxWidth()) { Text(ksolText("More tests", "अधिक टेस्ट")) }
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
                BookmarkAction("test",test.id,test.titleEn)
            }
        }
}

@Composable
private fun OfficialExamDialog(exam:ExamSyncController,restored:(ExamSyncController)->Unit,close:()->Unit,onResults:()->Unit) {
    val state by exam.state.collectAsState()
    val scope=rememberCoroutineScope()
    var position by remember { mutableStateOf(0) }
    var paletteOpen by remember { mutableStateOf(false) }
    // Review markers are UI-only and never submitted as answers or sent to the server.
    var review by remember { mutableStateOf(emptySet<Int>()) }
    var busy by remember(exam) { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var exit by remember { mutableStateOf(false) }
    var confirmReload by remember(exam, state.phase) { mutableStateOf(false) }
    var recoveryFailed by remember(exam) { mutableStateOf(false) }
    var pollingEnded by remember(exam, state.phase) { mutableStateOf(false) }
    var retryStatus by remember(exam) { mutableStateOf(0) }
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
    LaunchedEffect(exam, needsReconciliation, deadlineReached, retryStatus) {
        pollingEnded = false
        if (needsReconciliation) {
            val checks = if (deadlineReached) 12 else 6
            repeat(checks) {
                if (exam.reconcile()) return@LaunchedEffect
                if (it < checks - 1) delay(10000L)
            }
            pollingEnded = true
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
    LaunchedEffect(editable) {
        if (!editable) { confirm = false; paletteOpen = false } else recoveryFailed = false
    }
    Dialog(onDismissRequest={if(!busy && state.phase!=DraftSync.Finalizing) exit=true},
        properties=DialogProperties(usePlatformDefaultWidth=false, dismissOnClickOutside=false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(14.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    Text(ksolText("KSOL Examination", "KSOL परीक्षा"),Modifier.weight(1f),style=MaterialTheme.typography.titleMedium)
                    val left=countdown
                    Surface(color=if(left<=60L) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer,
                        shape=MaterialTheme.shapes.small) {
                        Text((left/60).toString().padStart(2,'0')+":"+(left%60).toString().padStart(2,'0'),
                            Modifier.padding(horizontal=10.dp,vertical=6.dp),style=MaterialTheme.typography.titleMedium)
                    }
                }
                Text(when(state.phase) {
                    DraftSync.Ready -> if (busy) ksolText("Saving answers…","उत्तर सुरक्षित हो रहे हैं…") else if (state.answersAcknowledged) ksolText("Answers saved","उत्तर सुरक्षित") else ksolText("Answer not yet confirmed","उत्तर की पुष्टि शेष")
                    DraftSync.Saving -> ksolText("Saving answers…","उत्तर सुरक्षित हो रहे हैं…")
                    DraftSync.Confirmed -> ksolText("Result confirmed","परिणाम पुष्ट")
                    DraftSync.Finalizing -> ksolText("Submitting test…","टेस्ट जमा हो रहा है…")
                    else -> if (pollingEnded) ksolText("Confirmation pending", "पुष्टि शेष है") else ksolText("Checking server status","सर्वर स्थिति जाँची जा रही है")
                }, style=MaterialTheme.typography.labelMedium, color=MaterialTheme.colorScheme.onSurfaceVariant)
                if(countdown==0L && state.phase!=DraftSync.Confirmed)
                    Text(ksolText("Time ended. Answers are locked; awaiting the official server result.", "समय समाप्त। उत्तर लॉक हैं; सर्वर के आधिकारिक परिणाम की प्रतीक्षा है।"),color=MaterialTheme.colorScheme.error)
                if(state.phase==DraftSync.Confirmed) {
                    val result=state.result
                    Text(if(result?.status=="submitted") ksolText("Examination completed","परीक्षा पूर्ण") else ksolText("Server confirmed: ","सर्वर पुष्टि: ")+result?.status)
                    if(result?.status=="submitted" && result.score!=null && result.total!=null)
                        Text(ksolText("Score: ","अंक: ")+result.score+" / "+result.total,style=MaterialTheme.typography.headlineMedium)
                    else Text(ksolText("No verified score is available for this terminal status. Check your Results tab.", "इस अंतिम स्थिति के लिए सत्यापित अंक उपलब्ध नहीं हैं। परिणाम टैब देखें।"))
                    Button(onClick=onResults, modifier=Modifier.fillMaxWidth()) { Text(ksolText("My results & scorecards", "मेरे परिणाम एवं स्कोरकार्ड")) }
                    OutlinedButton(onClick=close, modifier=Modifier.fillMaxWidth()) { Text(ksolText("Back to tests", "टेस्ट पर वापस")) }
                } else {
                    val question=exam.questions[position]
                    Text(ksolText("Question ","प्रश्न ")+(position+1)+" / "+exam.questions.size+" · "+state.answers.size+ksolText(" answered"," उत्तर दिए"))
                    LinearProgressIndicator(progress={state.answers.size.toFloat()/exam.questions.size},modifier=Modifier.fillMaxWidth())
                    Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically,
                        horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                        OutlinedButton(enabled=editable,onClick={paletteOpen=true},modifier=Modifier.weight(1f),
                            contentPadding=PaddingValues(horizontal=6.dp,vertical=6.dp)) {
                            Text(ksolText("Questions","प्रश्न सूची"))
                        }
                        FilterChip(selected=position in review,enabled=editable,
                            onClick={review=if(position in review) review-position else review+position},
                            label={Text(ksolText("Review","पुनः देखें")+" ("+review.size+")")},
                            modifier=Modifier.weight(1f))
                    }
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
                            TextButton(enabled=editable,onClick={answer(null)}) { Text(ksolText("Clear response", "उत्तर हटाएँ")) }
                        }
                    }
                    if(needsReconciliation) {
                        val canReload = !deadlineReached && state.phase in setOf(DraftSync.Conflict,DraftSync.Unavailable)
                        Text(when {
                            canReload && recoveryFailed -> ksolText("Answers not confirmed. Check your connection and retry.", "उत्तर की पुष्टि नहीं हुई। इंटरनेट जाँचकर फिर प्रयास करें।")
                            canReload -> ksolText("Reload keeps only answers saved on the server. The timer continues.", "दोबारा खोलने पर केवल सर्वर पर सुरक्षित उत्तर रहेंगे। समय चलता रहेगा।")
                            pollingEnded -> ksolText("No result confirmed yet. Check again or open Results.", "परिणाम की पुष्टि बाकी है। फिर जाँचें या परिणाम खोलें।")
                            else -> ksolText("Answers locked. Waiting for server confirmation.", "उत्तर लॉक हैं। सर्वर की पुष्टि का इंतज़ार है।")
                        },color=MaterialTheme.colorScheme.error)
                        if(canReload) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                                if (state.phase == DraftSync.Unavailable && !state.answersAcknowledged) {
                                    Button(enabled=!busy, modifier=Modifier.weight(1f), onClick={
                                        if (!busy) {
                                            busy=true
                                            scope.launch {
                                                try { recoveryFailed = !exam.retryUnsavedAnswers() }
                                                finally { busy=false }
                                            }
                                        }
                                    }) { Text(ksolText("Retry save","फिर सेव करें")) }
                                }
                                OutlinedButton(enabled=!busy, modifier=Modifier.weight(1f), onClick={confirmReload=true}) {
                                    Text(ksolText("Reload saved answers","सुरक्षित उत्तर फिर खोलें"))
                                }
                            }
                            if (confirmReload) AlertDialog(
                                onDismissRequest={confirmReload=false},
                                title={Text(ksolText("Reload server answers?", "सर्वर के उत्तर फिर खोलें?"))},
                                text={Text(ksolText("Unsaved changes on this device will be lost. The timer continues.",
                                    "इस डिवाइस के बिना सेव हुए बदलाव हट जाएँगे। समय चलता रहेगा।"))},
                                confirmButton={TextButton(enabled=!busy,onClick={
                                    confirmReload=false
                                    busy=true
                                    scope.launch {
                                        try {
                                            val fresh=exam.reloadSavedDraft()
                                            if(fresh!=null) restored(fresh) else recoveryFailed=true
                                        } finally { busy=false }
                                    }
                                }) { Text(ksolText("Reload","फिर खोलें")) }},
                                dismissButton={TextButton(onClick={confirmReload=false}) { Text(ksolText("Cancel","रद्द करें")) }}
                            )
                        }
                        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                            if(pollingEnded) TextButton(enabled=!busy,onClick={retryStatus++}) { Text(ksolText("Check again","फिर जाँचें")) }
                            if(!canReload) TextButton(enabled=!busy,onClick=onResults){Text(ksolText("Open results","परिणाम खोलें"))}
                            TextButton(enabled=!busy,onClick={exit=true}) { Text(ksolText("Exit","बाहर निकलें")) }
                        }
                    } else {
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(enabled=editable&&position>0,onClick={position--},modifier=Modifier.weight(1f)) { Text(ksolText("Previous", "पिछला")) }
                        Button(enabled=editable&&position<exam.questions.lastIndex,onClick={position++},modifier=Modifier.weight(1f)) { Text(ksolText("Next", "अगला")) }
                    }
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                        TextButton(enabled=!busy&&state.phase!=DraftSync.Finalizing,onClick={exit=true}) { Text(ksolText("Exit", "बाहर निकलें")) }
                        Button(enabled=editable,onClick={confirm=true}) { Text(ksolText("Submit test", "टेस्ट जमा करें")) }
                    }
                    }
                }
            }
        }
    }
    if(paletteOpen && editable) AlertDialog(
        onDismissRequest={paletteOpen=false},
        title={Text(ksolText("Question navigator","प्रश्न नेविगेटर"))},
        text={
            Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Text(ksolText("Answered: ","उत्तर दिए: ")+state.answers.size+
                    "  ·  "+ksolText("Unanswered: ","शेष: ")+(exam.questions.size-state.answers.size)+
                    "  ·  "+ksolText("Review: ","पुनः देखें: ")+review.size,
                    style=MaterialTheme.typography.bodySmall)
                Text(ksolText("✓ Answered · ★ Marked for review","✓ उत्तर दिए · ★ पुनः देखें"),
                    style=MaterialTheme.typography.labelSmall)
                Column(Modifier.heightIn(max=320.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement=Arrangement.spacedBy(4.dp)) {
                    exam.questions.indices.chunked(4).forEach { group ->
                        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                            group.forEach { index ->
                                val answered=index in state.answers
                                val marked=index in review
                                val description=ksolText("Question ","प्रश्न ")+(index+1)+
                                    if(answered) ksolText(", answered",", उत्तर दिया") else ksolText(", unanswered",", उत्तर शेष")
                                val status=description+(if(marked) ksolText(", marked for review",", पुनः देखने हेतु") else "")
                                FilterChip(selected=index==position,
                                    onClick={position=index;paletteOpen=false},
                                    modifier=Modifier.weight(1f).semantics { contentDescription=status },
                                    label={Text((index+1).toString()+(if(answered) "✓" else "")+(if(marked) "★" else ""),
                                        style=MaterialTheme.typography.labelSmall)})
                            }
                            repeat(4-group.size){Spacer(Modifier.weight(1f))}
                        }
                    }
                }
                Text(ksolText("Review marks last only while this examination screen is open.",
                    "पुनः देखने के चिह्न केवल इस परीक्षा स्क्रीन के खुले रहने तक रहते हैं।"),
                    style=MaterialTheme.typography.labelSmall)
            }
        },
        confirmButton={TextButton(onClick={paletteOpen=false}){Text(ksolText("Close","बंद करें"))}}
    )
    if(confirm && editable) AlertDialog(onDismissRequest={confirm=false},title={Text(ksolText("Submit official test?", "आधिकारिक टेस्ट जमा करें?"))},
        text={Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text(ksolText("Answered: ","उत्तर दिए: ")+state.answers.size+" / "+exam.questions.size)
            Text(ksolText("Unanswered: ","उत्तर शेष: ")+(exam.questions.size-state.answers.size))
            if(review.isNotEmpty()) Text(ksolText("Marked for review: ","पुनः देखने हेतु: ")+review.size)
            Text(ksolText("Your attempt will be finalized by the server. You cannot change answers after submission.", "सर्वर आपका प्रयास अंतिम करेगा। जमा करने के बाद उत्तर नहीं बदल सकेंगे।"))
        }},
        confirmButton={TextButton(onClick={
            confirm=false;busy=true
            scope.launch { try { exam.finish() } finally { busy=false } }
        }) { Text(ksolText("Submit", "जमा करें")) }},dismissButton={TextButton(onClick={confirm=false}) { Text(ksolText("Continue", "जारी रखें")) }})
    if(exit) AlertDialog(onDismissRequest={exit=false},title={Text(ksolText("Leave examination?", "परीक्षा छोड़ें?"))},
        text={Text(ksolText("The server deadline continues. Only acknowledged answers are retained.", "सर्वर का समय चलता रहेगा। केवल पुष्ट उत्तर सुरक्षित रहेंगे।"))},
        confirmButton={TextButton(enabled=!busy&&state.phase!=DraftSync.Finalizing,onClick={exit=false;close()}) { Text(ksolText("Leave", "छोड़ें")) }},dismissButton={TextButton(onClick={exit=false}) { Text(ksolText("Stay", "रुकें")) }})
}
