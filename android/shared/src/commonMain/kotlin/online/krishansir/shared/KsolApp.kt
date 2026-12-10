package online.krishansir.shared

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import online.krishansir.shared.auth.LoginScreen
import online.krishansir.shared.auth.RegistrationEntry
import online.krishansir.shared.auth.StudentProfilePanel
import online.krishansir.shared.auth.StudentProfileClient
import online.krishansir.shared.auth.StudentSessionController
import online.krishansir.shared.auth.TeacherSessionController
import online.krishansir.shared.auth.TeacherPortal
import online.krishansir.shared.auth.GoogleBrowserHandoff
import online.krishansir.shared.dashboard.DashboardOverview
import online.krishansir.shared.study.StudyLibrary
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.catalog.PublicCatalogClient
import online.krishansir.shared.catalog.CurrentAffairsClient
import online.krishansir.shared.catalog.CurrentAffairsScreen
import online.krishansir.shared.exam.ExamPracticePreview
import online.krishansir.shared.exam.ExamDraftClient
import online.krishansir.shared.exam.OfficialExamPanel
import online.krishansir.shared.auth.VerifiedStudentSession
import online.krishansir.shared.results.StudentResultClient
import online.krishansir.shared.results.ResultDashboard
import online.krishansir.shared.results.ResultPdfRenderer
import online.krishansir.shared.results.NativePdfRasterizer
import online.krishansir.shared.results.NativePdfExporter
import online.krishansir.shared.results.RasterizedPdfRenderer
import online.krishansir.shared.notifications.NotificationCenter
import online.krishansir.shared.notifications.StudentNotificationClient
import online.krishansir.shared.notifications.PushPreferenceStore
import online.krishansir.shared.notifications.PushSettings

private enum class Destination(val label: String, val description: String) {
    HOME("Home", "Explore KSOL"),
    STUDY("Study", "Study material, NCERT, PPT and PDF"),
    TESTS("Tests", "School and competitive examinations"),
    CURRENT("GK", "Current affairs and general awareness"),
    PROFILE("Profile", "Student and teacher accounts"),
    STUDENT("Student portal", "Student dashboard and learning progress"),
    TEACHER("Teacher portal", "Teacher dashboard and assigned classes"),
    RESULTS("Results", "Scorecards and result PDFs"),
    NOTIFICATIONS("Notifications", "Announcements and learning updates")
}
private val tabs = listOf(Destination.HOME, Destination.STUDY, Destination.TESTS, Destination.CURRENT, Destination.PROFILE)

@Composable
private fun NavIcon(destination: Destination) {
    val color = LocalContentColor.current
    Canvas(Modifier.size(23.dp)) {
        val w = size.width
        val h = size.height
        val stroke = 1.8.dp.toPx()
        fun line(x1: Float, y1: Float, x2: Float, y2: Float) =
            drawLine(color, Offset(x1*w,y1*h), Offset(x2*w,y2*h), stroke)
        when (destination) {
            Destination.HOME -> {
                line(.1f,.45f,.5f,.1f); line(.5f,.1f,.9f,.45f)
                line(.22f,.37f,.22f,.9f); line(.78f,.37f,.78f,.9f)
                line(.22f,.9f,.78f,.9f)
            }
            Destination.STUDY -> {
                drawRect(color, Offset(.1f*w,.15f*h), Size(.8f*w,.72f*h), style=Stroke(stroke))
                line(.5f,.15f,.5f,.87f)
            }
            Destination.TESTS -> {
                drawRect(color, Offset(.2f*w,.1f*h), Size(.6f*w,.8f*h), style=Stroke(stroke))
                for (y in listOf(.34f,.5f,.66f)) line(.32f,y,.68f,y)
            }
            Destination.CURRENT -> {
                drawCircle(color,.4f*w,style=Stroke(stroke))
                line(.15f,.5f,.85f,.5f); line(.5f,.1f,.5f,.9f)
            }
            else -> {
                drawCircle(color,.18f*w,Offset(.5f*w,.28f*h),style=Stroke(stroke))
                drawArc(color,180f,180f,false,Offset(.14f*w,.53f*h),Size(.72f*w,.68f*h),style=Stroke(stroke))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KsolApp(onExternalBack: ((Boolean) -> Unit)? = null, backRequest: Int = 0, rasterizer: NativePdfRasterizer? = null, exporter: NativePdfExporter? = null, pushStore: PushPreferenceStore? = null, startupReady: StartupReadyListener? = null) {
    val renderer = remember(rasterizer) { rasterizer?.let { RasterizedPdfRenderer(it) } }
    var laidOut by remember { mutableStateOf(false) }
    LaunchedEffect(laidOut, startupReady) {
        if (laidOut && startupReady != null) {
            withFrameNanos { }
            startupReady.onReady()
        }
    }
    Box(Modifier.fillMaxSize().onGloballyPositioned { laidOut = true }) {
        KsolContent(onExternalBack, backRequest, studentSession = null, pdfRenderer = renderer, pdfExporter = exporter, pushStore = pushStore)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun KsolContent(onExternalBack: ((Boolean) -> Unit)?, backRequest: Int, studentSession: StudentSessionController?,
    catalog: PublicCatalogClient? = null, studyPages: StudyPageClient? = null,
    resultsFactory: ((VerifiedStudentSession) -> StudentResultClient)? = null,
    pdfRenderer: ResultPdfRenderer? = null, pdfExporter: NativePdfExporter? = null,
    notificationsFactory: ((VerifiedStudentSession) -> StudentNotificationClient)? = null,
    pushStore: PushPreferenceStore? = null, currentAffairs: CurrentAffairsClient? = null,
    teacherSession: TeacherSessionController? = null, teacherBrowser: GoogleBrowserHandoff? = null, studentBrowser: GoogleBrowserHandoff? = null,
    profileFactory: ((VerifiedStudentSession)->StudentProfileClient)? = null,
    examFactory: ((VerifiedStudentSession)->ExamDraftClient)? = null,
    allowOfficialStart: Boolean = false) {
    var selected by rememberSaveable { mutableStateOf(Destination.HOME.name) }
    var theme by rememberSaveable { mutableStateOf("System") }
    val page = Destination.entries.firstOrNull { it.name == selected } ?: Destination.HOME
    val dark = when (theme) { "Dark" -> true; "Light" -> false; else -> isSystemInDarkTheme() }
    val activeTab = when(page) {
        Destination.STUDENT, Destination.TEACHER, Destination.RESULTS, Destination.NOTIFICATIONS -> Destination.PROFILE
        else -> page
    }
    val navigate: (Destination) -> Unit = { selected = it.name }
    val scheme = if (dark) darkColorScheme(primary = Color(0xFFA8C7FF), secondary = Color(0xFFFFB3B6))
        else lightColorScheme(primary = Color(0xFF153D77), secondary = Color(0xFFB32632))
    LaunchedEffect(page) { onExternalBack?.invoke(page != Destination.HOME) }
    LaunchedEffect(backRequest) {
        if (backRequest > 0) selected = Destination.HOME.name
    }
    MaterialTheme(colorScheme = scheme) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text("KSOL", style = MaterialTheme.typography.titleLarge) },
                    actions = { TextButton(onClick = { navigate(Destination.NOTIFICATIONS) }) { Text("Notifications") } },
                    navigationIcon = {
                        if (page != Destination.HOME) TextButton(onClick = { navigate(Destination.HOME) }) { Text("Back") }
                    }
                )
            },
            bottomBar = {
                NavigationBar {
                    tabs.forEach { item ->
                        NavigationBarItem(selected = activeTab == item, onClick = { navigate(item) },
                            icon = { NavIcon(item) }, label = { Text(item.label) })
                    }
                }
            }
        ) { insets ->
            key(page) {
                Column(
                    Modifier.fillMaxSize().padding(insets).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    BoxWithConstraints(Modifier.fillMaxWidth()) {
                        val availableWidth = maxWidth
                        Column(Modifier.widthIn(max = 850.dp).fillMaxWidth().align(Alignment.TopCenter),
                            verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            if (page == Destination.HOME) {
                                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                                    shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
                                    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text("KRISHAN SIR ONLINE LEARNING", style = MaterialTheme.typography.labelMedium)
                                        Text("Learn. Practice. Succeed.", style = MaterialTheme.typography.headlineMedium)
                                        Text("Welcome free online education")
                                        Button(onClick = { navigate(Destination.STUDY) }) { Text("Explore learning") }
                                    }
                                }
                                Text("Explore KSOL", style = MaterialTheme.typography.titleLarge)
                                val modules = listOf(Destination.STUDENT, Destination.TEACHER, Destination.TESTS,
                                    Destination.STUDY, Destination.CURRENT, Destination.RESULTS)
                                val columns = if (availableWidth >= 700.dp) 3 else if (availableWidth >= 340.dp) 2 else 1
                                modules.chunked(columns).forEach { group ->
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        group.forEach { item ->
                                            ElevatedCard(onClick = { navigate(item) }, modifier = Modifier.weight(1f)) {
                                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    Text(item.label, style = MaterialTheme.typography.titleMedium)
                                                    Text(item.description, style = MaterialTheme.typography.bodySmall)
                                                }
                                            }
                                        }
                                        repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                                    }
                                }
                                Text("Development build • Live services not connected", style = MaterialTheme.typography.labelSmall)
                            } else {
                                Text(page.label, style = MaterialTheme.typography.headlineMedium)
                                Text(page.description, style = MaterialTheme.typography.bodyLarge)
                                if (page == Destination.PROFILE) {
                                    listOf(Destination.STUDENT, Destination.TEACHER, Destination.RESULTS, Destination.NOTIFICATIONS).forEach { item ->
                                        OutlinedButton(onClick = { navigate(item) }, modifier = Modifier.fillMaxWidth()) { Text(item.label) }
                                    }
                                    Text("Appearance", style = MaterialTheme.typography.titleMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        listOf("System", "Light", "Dark").forEach { mode ->
                                            FilterChip(selected = theme == mode, onClick = { theme = mode }, label = { Text(mode) })
                                        }
                                    }
                                } else if (page == Destination.TEACHER && teacherSession != null) {
                                    TeacherPortal(teacherSession,teacherBrowser)
                                    RegistrationEntry(false)
                                } else if (page == Destination.STUDENT || page == Destination.TEACHER) {
                                    LoginScreen(student = page == Destination.STUDENT, controller = if (page == Destination.STUDENT) studentSession else null,
                                        browser = if(page == Destination.STUDENT) studentBrowser else null)
                                    if(page == Destination.STUDENT) StudentProfilePanel(studentSession,profileFactory)
                                    RegistrationEntry(page == Destination.STUDENT)
                                    DashboardOverview(
                                        student = page == Destination.STUDENT,
                                        openStudy = { navigate(Destination.STUDY) },
                                        openTests = { navigate(Destination.TESTS) },
                                        openGk = { navigate(Destination.CURRENT) },
                                        openResults = { navigate(Destination.RESULTS) }
                                    )
                                } else if (page == Destination.STUDY && catalog != null && studyPages != null) {
                                    StudyLibrary(catalog, studyPages)
                                } else if (page == Destination.TESTS) {
                                    OfficialExamPanel(studentSession,examFactory,catalog,allowOfficialStart)
                                    ExamPracticePreview(catalog)
                                } else if (page == Destination.CURRENT) {
                                    CurrentAffairsScreen(currentAffairs)
                                } else if (page == Destination.RESULTS) {
                                    ResultDashboard(studentSession, resultsFactory, pdfRenderer, pdfExporter) { navigate(Destination.STUDENT) }
                                } else if (page == Destination.NOTIFICATIONS) {
                                    NotificationCenter(studentSession, notificationsFactory) { navigate(Destination.STUDENT) }
                                    PushSettings(pushStore)
                                } else {
                                    OutlinedCard(Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text("Not connected yet", style = MaterialTheme.typography.titleMedium)
                                            Text("This development screen does not use live student, teacher or examination data.")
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
