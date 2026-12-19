package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.auth.StudentSessionController
import online.krishansir.shared.auth.StudentSessionState
import online.krishansir.shared.auth.VerifiedStudentSession
import online.krishansir.shared.ksolText
import online.krishansir.shared.study.DailyStudyPlanSave
import online.krishansir.shared.study.DailyStudyPlanSnapshot
import online.krishansir.shared.study.StudentDailyStudyPlannerService

@Composable
internal fun StudentDailyStudyPlanner(
    controller:StudentSessionController?,
    factory:((VerifiedStudentSession)->StudentDailyStudyPlannerService)?
) {
    if(controller==null||factory==null) {
        Text(ksolText("Planner is not connected in this build.","इस बिल्ड में अध्ययन योजनाकार उपलब्ध नहीं है।"))
        return
    }
    val state by controller.state.collectAsState()
    var owner by remember(controller){mutableStateOf<String?>(null)}
    LaunchedEffect(controller,state) {
        if(state==StudentSessionState.SignedIn) {
            while(true) {
                owner=controller.verifiedSession()?.userId
                delay(500L)
            }
        } else owner=null
    }
    val current=owner
    if(current==null) {
        Text(ksolText("Sign in to open your study planner.","अध्ययन योजना खोलने के लिए लॉगिन करें।"))
        return
    }
    key(current) { PlannerForOwner(controller,factory,current) }
}

@Composable
private fun PlannerForOwner(
    controller:StudentSessionController,
    factory:(VerifiedStudentSession)->StudentDailyStudyPlannerService,
    owner:String
) {
    val scope=rememberCoroutineScope()
    val plannerUnavailableMessage = ksolText("Planner unavailable. Refresh to retry.","योजना उपलब्ध नहीं है। पुनः प्रयास करें।")
    val planSavedMessage = ksolText("Plan saved securely.","योजना सुरक्षित हो गई।")
    val planConflictMessage = ksolText("This plan changed elsewhere. Refresh before saving again.", "यह योजना किसी अन्य जगह बदली गई है। दोबारा सेव करने से पहले रिफ्रेश करें।")
    val planUnconfirmedMessage = ksolText("Save was not confirmed. Refresh before retrying.", "सेव की पुष्टि नहीं हुई। पुनः प्रयास करने से पहले रिफ्रेश करें।")
    var snapshot by remember(owner){mutableStateOf<DailyStudyPlanSnapshot?>(null)}
    var goal by remember(owner){mutableIntStateOf(60)}
    var completed by remember(owner){mutableIntStateOf(0)}
    var tasks by remember(owner){mutableStateOf(emptySet<String>())}
    var busy by remember(owner){mutableStateOf(true)}
    var saving by remember(owner){mutableStateOf(false)}
    var goalMenu by remember(owner){mutableStateOf(false)}
    var expandedHistory by remember(owner){mutableStateOf(false)}
    var refresh by remember(owner){mutableIntStateOf(0)}
    var notice by remember(owner){mutableStateOf("")}
    var isError by remember(owner){mutableStateOf(false)}

    suspend fun <T> withApi(block:suspend (StudentDailyStudyPlannerService)->T):T? {
        val session=controller.verifiedSession()?.takeIf{it.userId==owner&&!it.isExpired()}?:return null
        val api=factory(session)
        return try{block(api)}finally{api.close()}
    }
    LaunchedEffect(owner,refresh) {
        busy=true
        val loaded=withApi{it.load()}
        if(controller.verifiedSession()?.userId==owner) {
            snapshot=loaded
            val today=loaded?.today
            goal=today?.goalMinutes?:60
            completed=today?.completedMinutes?:0
            tasks=today?.completedTasks?:emptySet()
            notice=if(loaded==null)plannerUnavailableMessage else ""
            isError=loaded==null
        }
        busy=false
    }
    val goals=listOf(15,30,45,60,90,120,180)
    val taskOptions=listOf(
        "material" to ksolText("Study material","अध्ययन सामग्री"),
        "test" to ksolText("Test","टेस्ट"),
        "review" to ksolText("Revision","रिवीजन")
    )
    Text(ksolText("Personalized study planner","व्यक्तिगत अध्ययन योजना"),style=MaterialTheme.typography.titleLarge)
    Text(ksolText("Plan your daily study goal and record your own progress. These are personal plan entries, not official activity or exam records.",
        "अपने दैनिक अध्ययन लक्ष्य और प्रगति दर्ज करें। ये आपकी निजी योजना है, आधिकारिक गतिविधि या परीक्षा रिकॉर्ड नहीं।"),
        style=MaterialTheme.typography.bodySmall)
    if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    else if(snapshot==null) {
        Text(notice,color=MaterialTheme.colorScheme.error)
        OutlinedButton(onClick={refresh++}){Text(ksolText("Retry","पुनः प्रयास करें"))}
    } else {
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
                Text(ksolText("Today's plan","आज की योजना"),style=MaterialTheme.typography.titleMedium)
                Text(snapshot?.today?.studyDate?:ksolText("Today · India time","आज · भारतीय समय"))
                Box(Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick={goalMenu=true},modifier=Modifier.fillMaxWidth(),enabled=!saving) {
                        Text(ksolText("Daily goal: ","दैनिक लक्ष्य: ")+goal+ksolText(" min"," मिनट"))
                    }
                    DropdownMenu(expanded=goalMenu,onDismissRequest={goalMenu=false}) {
                        goals.forEach { value ->
                            DropdownMenuItem(text={Text(value.toString()+ksolText(" minutes"," मिनट"))},
                                onClick={goal=value;goalMenu=false})
                        }
                    }
                }
                Text(ksolText("Completed study minutes","पूरे किए अध्ययन मिनट"),style=MaterialTheme.typography.labelLarge)
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                    OutlinedButton(onClick={completed=(completed-15).coerceAtLeast(0)},enabled=!saving&&completed>0) { Text("−15") }
                    Text(completed.toString()+ksolText(" min"," मिनट"),style=MaterialTheme.typography.titleLarge)
                    OutlinedButton(onClick={completed=(completed+15).coerceAtMost(1440)},enabled=!saving&&completed<1440) { Text("+15") }
                }
                Text(ksolText("Tasks completed","पूरे किए कार्य"),style=MaterialTheme.typography.labelLarge)
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                    taskOptions.forEach { (id,label) ->
                        FilterChip(selected=id in tasks,onClick={tasks=if(id in tasks)tasks-id else tasks+id},
                            enabled=!saving,label={Text(label,style=MaterialTheme.typography.labelSmall)})
                    }
                }
                Button(onClick={
                    saving=true;notice="";isError=false
                    scope.launch {
                        val result=withApi{it.save(snapshot?.today,goal,completed,tasks)}
                        when(result) {
                            is DailyStudyPlanSave.Saved -> {
                                val old=snapshot
                                if(old!=null) {
                                    val history=(listOf(result.plan)+old.recentDays.filter{it.studyDate!=result.plan.studyDate}).take(7)
                                    snapshot=old.copy(today=result.plan,recentDays=history)
                                }
                                notice=planSavedMessage
                                isError=false
                            }
                            DailyStudyPlanSave.Conflict -> {
                                notice=planConflictMessage
                                isError=true
                            }
                            else -> {
                                notice=planUnconfirmedMessage
                                isError=true
                            }
                        }
                        saving=false
                    }
                },enabled=!saving&&!busy,modifier=Modifier.fillMaxWidth()) {
                    Text(if(saving)ksolText("Saving…","सेव हो रहा है…")else ksolText("Save today's plan","आज की योजना सेव करें"))
                }
                if(notice.isNotBlank()) Text(notice,style=MaterialTheme.typography.bodySmall,
                    color=if(isError)MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                TextButton(onClick={refresh++},enabled=!saving){Text(ksolText("Refresh plan","योजना रिफ्रेश करें"))}
            }
        }
        val history=snapshot?.recentDays.orEmpty()
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(7.dp)) {
                Text(ksolText("Recent planned days","हाल के योजनाबद्ध दिन"),style=MaterialTheme.typography.titleMedium)
                if(history.isEmpty()) Text(ksolText("No saved plan yet.","अभी कोई योजना सेव नहीं है।"))
                else {
                    val minutes=history.sumOf{it.completedMinutes}
                    Text(ksolText("Last ","पिछले ")+history.size+ksolText(" saved days · "," सेव दिनों · ")+minutes+ksolText(" completed minutes"," पूरे मिनट"))
                    history.take(if(expandedHistory)7 else 3).forEach { day ->
                        HorizontalDivider()
                        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                            Text(day.studyDate,style=MaterialTheme.typography.bodySmall)
                            Text(day.completedMinutes.toString()+"/"+day.goalMinutes+ksolText(" min"," मिनट"),
                                style=MaterialTheme.typography.labelLarge)
                        }
                        LinearProgressIndicator(progress={(day.completedMinutes.toFloat()/day.goalMinutes).coerceIn(0f,1f)},modifier=Modifier.fillMaxWidth())
                    }
                    if(history.size>3) TextButton(onClick={expandedHistory=!expandedHistory}) {
                        Text(if(expandedHistory)ksolText("Show less","कम दिखाएँ")else ksolText("Show recent history","हाल का इतिहास देखें"))
                    }
                }
                Text(ksolText("Plans are self-reported and do not alter your official activity ledger.",
                    "यह योजना स्वयं दर्ज की जाती है और आधिकारिक गतिविधि रिकॉर्ड को नहीं बदलती।"),
                    style=MaterialTheme.typography.labelSmall)
            }
        }
    }
}
