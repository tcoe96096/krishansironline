package online.krishansir.shared

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.graphics.ImageBitmap
import org.jetbrains.compose.resources.ExperimentalResourceApi
import org.jetbrains.compose.resources.decodeToImageBitmap
import online.krishansir.shared.resources.Res
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import online.krishansir.shared.catalog.PublicHeadlineStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collect
import io.ktor.http.*
import online.krishansir.shared.auth.LoginScreen
import online.krishansir.shared.auth.RegistrationEntry
import online.krishansir.shared.auth.StudentProfilePanel
import online.krishansir.shared.auth.NativeWhatsAppSettings
import online.krishansir.shared.auth.StudentProfileClient
import online.krishansir.shared.auth.StudentAuthClient
import online.krishansir.shared.auth.StudentBrowserHost
import online.krishansir.shared.auth.StudentBrowserReturn
import online.krishansir.shared.auth.StudentBrowser
import online.krishansir.shared.auth.GoogleCodeExchangeClient
import online.krishansir.shared.auth.GoogleLearnerRegistrationClient
import online.krishansir.shared.auth.GooglePkceFlow
import online.krishansir.shared.auth.NativeLearnerRegistration
import online.krishansir.shared.auth.OwnStudentProfile
import online.krishansir.shared.auth.ProfileResponse
import online.krishansir.shared.auth.StudentRefreshVault
import online.krishansir.shared.auth.VaultStudentRefreshStore
import online.krishansir.shared.auth.StudentSessionController
import online.krishansir.shared.auth.StudentSessionState
import online.krishansir.shared.auth.TeacherSessionController
import online.krishansir.shared.auth.TeacherPortal
import online.krishansir.shared.auth.TeacherWebsiteWorkspace
import online.krishansir.shared.auth.GoogleBrowserHandoff
import online.krishansir.shared.dashboard.StudentCategoryHeader
import online.krishansir.shared.dashboard.StudentWorkspaceNavigation
import online.krishansir.shared.dashboard.StudentWorkspaceQuickAccess
import online.krishansir.shared.dashboard.StudentReadingDashboard
import online.krishansir.shared.dashboard.StudyActivityService
import online.krishansir.shared.dashboard.DailyStudyActivity
import online.krishansir.shared.study.StudyLibrary
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.catalog.PublicCatalogClient
import online.krishansir.shared.catalog.CurrentAffairsClient
import online.krishansir.shared.catalog.CurrentAffairsScreen
import online.krishansir.shared.catalog.NativeGkPractice
import online.krishansir.shared.catalog.gkStudyModes
import online.krishansir.shared.exam.ExamDraftClient
import online.krishansir.shared.exam.OfficialExamPanel
import online.krishansir.shared.auth.VerifiedStudentSession
import online.krishansir.shared.results.StudentResultClient
import online.krishansir.shared.results.ResultResponse
import online.krishansir.shared.notifications.readyResults
import online.krishansir.shared.notifications.ResultFocus
import online.krishansir.shared.results.ResultDashboard
import online.krishansir.shared.results.StudentPerformanceDashboard
import online.krishansir.shared.results.ResultPdfRenderer
import online.krishansir.shared.results.NativePdfRasterizer
import online.krishansir.shared.results.NativePdfExporter
import online.krishansir.shared.results.NativeStudyExporter
import online.krishansir.shared.study.LocalStudyExporter
import online.krishansir.shared.study.StudyExportHistoryStore
import online.krishansir.shared.study.StudyExportHistory
import online.krishansir.shared.study.LocalStudyExportHistory
import online.krishansir.shared.study.StudyExportHistoryPanel
import online.krishansir.shared.results.RasterizedPdfRenderer
import online.krishansir.shared.notifications.NotificationCenter
import online.krishansir.shared.notifications.StudentNotificationClient
import online.krishansir.shared.notifications.PushPreferenceStore
import online.krishansir.shared.notifications.PushSettings
import online.krishansir.shared.notifications.PushPreferenceCodec
import online.krishansir.shared.notifications.InAppNoticeTracker
import online.krishansir.shared.support.StudentSupportClient
import online.krishansir.shared.support.NativeSupportCenter
import online.krishansir.shared.study.ReadingProgressService
import online.krishansir.shared.study.LocalReadingProgress
import online.krishansir.shared.study.BookmarkService
import online.krishansir.shared.study.LocalBookmarks
import online.krishansir.shared.study.StudentBookmarks
import online.krishansir.shared.study.FlashcardService
import online.krishansir.shared.study.NativeFlashcards
import online.krishansir.shared.study.MistakeNotebookService
import online.krishansir.shared.study.MistakeNotebook

/** Local non-account preferences only; no tokens or learner data. */
interface AppAppearanceStore {
    fun read(): String?
    fun write(value: String): Boolean
}

internal data class AppAppearance(val theme: String = "System", val language: String = "en") {
    fun encode(): String = "$theme:$language"
    companion object {
        fun decode(raw: String?): AppAppearance {
            val parts = raw?.split(':') ?: return AppAppearance()
            if (parts.size != 2 || parts[0] !in setOf("System", "Light", "Dark") ||
                parts[1] !in setOf("en", "hi")) return AppAppearance()
            return AppAppearance(parts[0], parts[1])
        }
    }
}

/** Device memory pressure signal only: no account or content data. */
object AppMemoryPressure {
    internal val revision = MutableStateFlow(0L)
    fun trim() {
        while (true) {
            val previous = revision.value
            if (revision.compareAndSet(previous, previous + 1L)) return
        }
    }
}

private enum class Destination(val label: String, val description: String) {
    HOME("Home", "Explore KSOL"),
    STUDY("Study", "Study material, NCERT, PPT and PDF"),
    TESTS("Tests", "School and competitive examinations"),
    CURRENT("Updates", "Current affairs and general awareness"),
    PROFILE("Profile", "Student account and learning progress"),
    SETTINGS("Settings", "Manage appearance, notifications and app updates"),
    STUDENT("Student portal", "Student dashboard and learning progress"),
    TEACHER("Teacher portal", "Teacher dashboard and assigned classes"),
    RESULTS("Results", "Scorecards and result PDFs"),
    NOTIFICATIONS("Notifications", "Announcements and learning updates"),
    CLASSES("Classes", "School learning • Classes 6–12"),
    COMPETITIVE("Competitive exams", "Exam-wise preparation"),
    BOOKS("Digital Library", "Published KSOL study materials and textbook information"),
    VIDEOS("Video classes", "Native video lessons"),
    ABOUT("About KSOL", "Educator, mission and academic team"),
    SUPPORT("Help & contact", "Support, feedback and assistance")
}
@Composable
private fun Destination.localizedLabel(): String = ksolText(label, when(this) {
    Destination.HOME -> "होम"
    Destination.STUDY -> "अध्ययन"
    Destination.TESTS -> "टेस्ट"
    Destination.CURRENT -> "समसामयिकी"
    Destination.PROFILE -> "प्रोफ़ाइल"
    Destination.SETTINGS -> "सेटिंग्स"
    Destination.STUDENT -> "विद्यार्थी पोर्टल"
    Destination.TEACHER -> "शिक्षक पोर्टल"
    Destination.RESULTS -> "परिणाम"
    Destination.NOTIFICATIONS -> "सूचनाएँ"
    Destination.CLASSES -> "कक्षाएँ"
    Destination.COMPETITIVE -> "प्रतियोगी परीक्षाएँ"
    Destination.BOOKS -> "डिजिटल पुस्तकालय"
    Destination.VIDEOS -> "वीडियो कक्षाएँ"
    Destination.ABOUT -> "KSOL परिचय"
    Destination.SUPPORT -> "सहायता एवं संपर्क"
})

@Composable
private fun Destination.localizedDescription(): String = ksolText(description, when(this) {
    Destination.HOME -> "KSOL की सुविधाएँ"
    Destination.STUDY -> "अध्ययन सामग्री, PPT और PDF"
    Destination.TESTS -> "स्कूल और प्रतियोगी परीक्षाएँ"
    Destination.CURRENT -> "समसामयिकी एवं सामान्य ज्ञान"
    Destination.PROFILE -> "विद्यार्थी खाता और अध्ययन प्रगति"
    Destination.SETTINGS -> "डिजाइन, सूचनाएँ और ऐप अपडेट"
    Destination.STUDENT -> "विद्यार्थी डैशबोर्ड"
    Destination.TEACHER -> "शिक्षक डैशबोर्ड"
    Destination.RESULTS -> "स्कोरकार्ड एवं परिणाम PDF"
    Destination.NOTIFICATIONS -> "घोषणाएँ और अध्ययन अपडेट"
    Destination.CLASSES -> "कक्षा 6 से 12"
    Destination.COMPETITIVE -> "परीक्षावार तैयारी"
    Destination.BOOKS -> "प्रकाशित KSOL अध्ययन सामग्री"
    Destination.VIDEOS -> "ऐप में वीडियो पाठ"
    Destination.ABOUT -> "शिक्षक, उद्देश्य और अकादमिक टीम"
    Destination.SUPPORT -> "सहायता एवं प्रतिक्रिया"
})

private val tabs = listOf(Destination.HOME, Destination.STUDY, Destination.TESTS, Destination.CURRENT, Destination.PROFILE)

private fun parentDestination(page: Destination): Destination = when (page) {
    Destination.STUDENT, Destination.TEACHER, Destination.RESULTS, Destination.NOTIFICATIONS,
    Destination.SETTINGS, Destination.ABOUT, Destination.SUPPORT -> Destination.PROFILE
    Destination.CLASSES, Destination.BOOKS, Destination.VIDEOS -> Destination.STUDY
    Destination.COMPETITIVE -> Destination.TESTS
    else -> Destination.HOME
}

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
            Destination.TEACHER -> {
                drawRect(color, Offset(.08f*w,.12f*h), Size(.84f*w,.57f*h), style=Stroke(stroke))
                line(.5f,.69f,.5f,.91f); line(.25f,.91f,.75f,.91f)
                line(.25f,.3f,.75f,.3f); line(.25f,.47f,.58f,.47f)
            }
            Destination.RESULTS -> {
                line(.12f,.9f,.9f,.9f); line(.25f,.8f,.25f,.55f)
                line(.5f,.8f,.5f,.2f); line(.75f,.8f,.75f,.38f)
            }
            Destination.NOTIFICATIONS -> {
                drawArc(color,180f,180f,false,Offset(.23f*w,.12f*h),Size(.54f*w,.68f*h),style=Stroke(stroke))
                line(.23f,.46f,.23f,.72f); line(.77f,.46f,.77f,.72f)
                line(.12f,.72f,.88f,.72f); line(.4f,.88f,.6f,.88f)
            }
            Destination.VIDEOS -> {
                drawRect(color, Offset(.08f*w,.18f*h), Size(.84f*w,.64f*h), style=Stroke(stroke))
                line(.42f,.34f,.68f,.5f); line(.68f,.5f,.42f,.66f); line(.42f,.66f,.42f,.34f)
            }
            Destination.BOOKS, Destination.CLASSES -> {
                drawRect(color, Offset(.12f*w,.12f*h), Size(.76f*w,.76f*h), style=Stroke(stroke))
                line(.5f,.12f,.5f,.88f)
            }
            Destination.COMPETITIVE -> {
                drawCircle(color,.4f*w,style=Stroke(stroke))
                drawCircle(color,.23f*w,style=Stroke(stroke))
                drawCircle(color,.06f*w)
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
fun KsolApp(onExternalBack: ((Boolean) -> Unit)? = null, backRequest: Int = 0, rasterizer: NativePdfRasterizer? = null, exporter: NativePdfExporter? = null, pushStore: PushPreferenceStore? = null, androidVersionCode: Int? = null, androidApkTransfer: AndroidApkTransfer? = null, studentVault: StudentRefreshVault? = null, startupReady: StartupReadyListener? = null, androidUpdateForeground: Boolean = true, browserHost: StudentBrowserHost? = null, lessonStorage: LessonStorage? = null, appearanceStore: AppAppearanceStore? = null, headlineStore: PublicHeadlineStore? = null, studyExportStore: StudyExportHistoryStore? = null) {
    val renderer = remember(rasterizer) { rasterizer?.let { RasterizedPdfRenderer(it) } }
    val publicHome = remember { createPublicHomeCatalog() }
    val publicPages = remember { createPublicStudyPages() }
    LaunchedEffect(publicPages, publicHome) {
        AppMemoryPressure.revision.collect {
            publicPages?.clearMemoryCache()
            publicHome?.clearMediaCache()
            clearVideoMediaCache()
        }
    }
    val publicNews = remember(headlineStore) { CurrentAffairsClient(offlineStore = headlineStore) }
    DisposableEffect(publicHome, publicPages, publicNews) { onDispose { publicHome?.close(); publicPages?.close(); publicNews.close() } }
    val pilotConfig = remember { createStudentPilotConfig() }
    val pilotAuth = remember(pilotConfig) { pilotConfig?.let { StudentAuthClient(it) } }
    val browser = remember(browserHost, pilotConfig) {
        if ((StudentBrowserReturn.verifiedLinksEnabled || PublicHomeConfig.googleOAuthPilot) &&
            browserHost != null && pilotConfig != null)
            StudentBrowser(browserHost) else null
    }
    val exchange = remember(browser, pilotConfig) {
        if (browser != null && pilotConfig != null) GoogleCodeExchangeClient(pilotConfig) else null
    }
    DisposableEffect(exchange) { onDispose { exchange?.close() } }
    val pilotStudent = remember(pilotAuth, studentVault, exchange) {
        pilotAuth?.let { auth ->
            StudentSessionController(auth, googleFlow = if (exchange == null) null else pilotConfig?.let(::GooglePkceFlow),
                googleExchange = exchange, refreshStore = studentVault?.let(::VaultStudentRefreshStore))
        }
    }
    val pilotRegistrationFactory: (() -> GoogleLearnerRegistrationClient)? = remember(pilotConfig) {
        pilotConfig?.let { config -> { GoogleLearnerRegistrationClient(config) } }
    }
    var pilotReady by remember(pilotStudent) { mutableStateOf(pilotStudent == null) }
    LaunchedEffect(pilotStudent) {
        pilotStudent?.restoreStoredSession()
        pilotReady = true
    }
    val pilotProfileFactory: ((VerifiedStudentSession) -> StudentProfileClient)? = remember(pilotConfig) {
        pilotConfig?.let { config -> { session: VerifiedStudentSession -> StudentProfileClient(config, null, session) } }
    }
    val pilotResultsFactory: ((VerifiedStudentSession) -> StudentResultClient)? = remember(pilotConfig) {
        if (!PublicHomeConfig.resultPilot) null
        else pilotConfig?.let { config -> { session: VerifiedStudentSession -> StudentResultClient(config, null, session) } }
    }
    val pilotExamFactory: ((VerifiedStudentSession) -> ExamDraftClient)? = remember(pilotConfig) {
        if (!PublicHomeConfig.officialExamResume) null
        else pilotConfig?.let { config -> { session: VerifiedStudentSession -> ExamDraftClient(config, null, session) } }
    }
    val pilotNotificationsFactory: ((VerifiedStudentSession) -> StudentNotificationClient)? = remember(pilotConfig) {
        if (!PublicHomeConfig.noticePilot) null
        else pilotConfig?.let { config -> { session: VerifiedStudentSession -> StudentNotificationClient(config, null, session) } }
    }
    val supportFactory: ((VerifiedStudentSession) -> StudentSupportClient)? = remember(pilotConfig) {
        pilotConfig?.let { config -> { session: VerifiedStudentSession -> StudentSupportClient(config, session) } }
    }
    val readingProgress = remember(pilotConfig, pilotStudent) {
        if(pilotConfig != null && pilotStudent != null) ReadingProgressService(pilotConfig, pilotStudent) else null
    }
    val bookmarks = remember(pilotConfig,pilotStudent) { if(pilotConfig!=null && pilotStudent!=null) BookmarkService(pilotConfig,pilotStudent) else null }
    val mistakes = remember(pilotConfig,pilotStudent) { if(pilotConfig!=null && pilotStudent!=null) MistakeNotebookService(pilotConfig,pilotStudent) else null }
    val flashcards = remember(pilotConfig,pilotStudent) { if(pilotConfig!=null && pilotStudent!=null) FlashcardService(pilotConfig,pilotStudent) else null }
    val activity = remember(pilotConfig,pilotStudent) { if(pilotConfig!=null && pilotStudent!=null) StudyActivityService(pilotConfig,pilotStudent) else null }
    DisposableEffect(activity) { onDispose { activity?.close() } }
    DisposableEffect(flashcards) { onDispose { flashcards?.close() } }
    DisposableEffect(mistakes) { onDispose { mistakes?.close() } }
    DisposableEffect(bookmarks) { onDispose { bookmarks?.close() } }
    DisposableEffect(readingProgress) { onDispose { readingProgress?.close() } }
    DisposableEffect(pilotAuth) { onDispose { pilotAuth?.close() } }
    LaunchedEffect(pilotStudent) {
        if (pilotStudent != null) {
            var lastVerified: VerifiedStudentSession? = null
            var nextCheck: kotlin.time.TimeMark? = null
            while (true) {
                kotlinx.coroutines.delay(1000L)
                val session = pilotStudent.verifiedSession()
                if (session !== lastVerified) {
                    lastVerified = session
                    nextCheck = if (session == null) null else kotlin.time.TimeSource.Monotonic.markNow()
                }
                if (session != null && (nextCheck?.elapsedNow()?.inWholeSeconds ?: 0L) >= 60L) {
                    pilotStudent.refreshIfCurrent(session)
                    nextCheck = kotlin.time.TimeSource.Monotonic.markNow()
                }
            }
        }
    }
    if (!pilotReady) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        return
    }
    var firstLayout by remember { mutableStateOf(false) }
    LaunchedEffect(firstLayout, startupReady) {
        if (firstLayout && startupReady != null) {
            withFrameNanos { }
            startupReady.onReady()
        }
    }
    Box(Modifier.fillMaxSize().onGloballyPositioned { firstLayout = true }) {
        KsolContent(onExternalBack, backRequest, studyExportStore = studyExportStore, appearanceStore = appearanceStore, lessonStorage = lessonStorage, studentSession = pilotStudent, studentBrowser = browser, registrationFactory = pilotRegistrationFactory, activity = activity, flashcards = flashcards, mistakes = mistakes, bookmarks = bookmarks, readingProgress = readingProgress, supportFactory = supportFactory, profileFactory = pilotProfileFactory, resultsFactory = pilotResultsFactory, notificationsFactory = pilotNotificationsFactory, examFactory = pilotExamFactory, allowOfficialStart = PublicHomeConfig.officialExamResume && PublicHomeConfig.officialExamStart, catalog = publicHome, studyPages = publicPages, currentAffairs = publicNews, pdfRenderer = renderer, pdfExporter = exporter, pushStore = pushStore, publicHome = publicHome, androidVersionCode = androidVersionCode, androidApkTransfer = androidApkTransfer, androidUpdateForeground = androidUpdateForeground)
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
    allowOfficialStart: Boolean = false, publicHome: PublicCatalogClient? = null, androidVersionCode: Int? = null, androidApkTransfer: AndroidApkTransfer? = null, androidUpdateForeground: Boolean = true,
    supportFactory: ((VerifiedStudentSession) -> StudentSupportClient)? = null, readingProgress: ReadingProgressService? = null, bookmarks: BookmarkService? = null, mistakes: MistakeNotebookService? = null, flashcards: FlashcardService? = null, activity: StudyActivityService? = null, lessonStorage: LessonStorage? = null, appearanceStore: AppAppearanceStore? = null, studyExportStore: StudyExportHistoryStore? = null,
    registrationFactory: (() -> GoogleLearnerRegistrationClient)? = null) {
    val exportHistory = remember(studyExportStore) { StudyExportHistory(studyExportStore) }
    var selected by rememberSaveable { mutableStateOf(Destination.HOME.name) }
    val initialAppearance = remember(appearanceStore) {
        AppAppearance.decode(runCatching { appearanceStore?.read() }.getOrNull())
    }
    var theme by rememberSaveable { mutableStateOf(initialAppearance.theme) }
    val appLanguage = rememberSaveable { mutableStateOf(initialAppearance.language) }
    var appearanceWarning by remember { mutableStateOf(false) }
    fun changeAppearance(nextTheme: String, nextLanguage: String) {
        val next = AppAppearance(nextTheme, nextLanguage)
        theme = next.theme
        appLanguage.value = next.language
        appearanceWarning = appearanceStore != null &&
            !runCatching { appearanceStore.write(next.encode()) }.getOrDefault(false)
    }
    val page = Destination.entries.firstOrNull { it.name == selected && it != Destination.TEACHER } ?: Destination.HOME
    val dark = when (theme) { "Dark" -> true; "Light" -> false; else -> isSystemInDarkTheme() }
    val activeTab = when(page) {
        Destination.STUDENT, Destination.TEACHER, Destination.RESULTS, Destination.NOTIFICATIONS, Destination.SETTINGS -> Destination.PROFILE
        Destination.CLASSES, Destination.BOOKS, Destination.VIDEOS -> Destination.STUDY
        Destination.COMPETITIVE -> Destination.TESTS
        Destination.ABOUT, Destination.SUPPORT -> Destination.PROFILE
        else -> page
    }
    var newsPeriod by rememberSaveable { mutableStateOf("daily") }
    var studyClass by rememberSaveable { mutableStateOf("All") }
    var competitiveQuery by rememberSaveable { mutableStateOf("") }
    var testFilter by rememberSaveable { mutableStateOf("all") }
    var focusedTestId by rememberSaveable { mutableStateOf<String?>(null) }
    var afterLogin by rememberSaveable { mutableStateOf<String?>(null) }
    var registeringUniversal by rememberSaveable { mutableStateOf(false) }
    var guestEntryDismissed by rememberSaveable { mutableStateOf(false) }
    var aboutSection by rememberSaveable { mutableStateOf("about") }
    var supportPolicy by rememberSaveable { mutableStateOf<String?>(null) }
    // Bounded, device-local route history: no account information or exam answers.
    var routeHistory by rememberSaveable { mutableStateOf("") }
    fun history(): List<String> = routeHistory.split(',').filter { name ->
        Destination.entries.any { it.name == name && it != Destination.TEACHER }
    }
    fun popHistory(): Destination? {
        val stack = history()
        val last = stack.lastOrNull() ?: return null
        routeHistory = stack.dropLast(1).joinToString(",")
        return Destination.entries.firstOrNull { it.name == last }
    }
    fun pushRoute(target: Destination) {
        if (target == Destination.TEACHER || target == page) return
        routeHistory = if (target == Destination.HOME) "" else
            (history() + page.name).takeLast(24).joinToString(",")
        selected = target.name
    }
    var studentPanel by rememberSaveable { mutableStateOf("overview") }
    val examLoginState = studentSession?.state?.collectAsState()?.value
    LaunchedEffect(examLoginState) { if(examLoginState != StudentSessionState.SignedIn) studentPanel="overview" }
    LaunchedEffect(page, examLoginState, afterLogin) {
        val target = afterLogin ?: return@LaunchedEffect
        if (page != Destination.STUDENT) {
            afterLogin = null
            if (page != Destination.TESTS) focusedTestId = null
        } else if (examLoginState == StudentSessionState.SignedIn) {
            afterLogin = null
            // The login interstitial is not a separate back-stack entry.
            if (history().lastOrNull() == target) popHistory()
            selected = target
        }
    }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    val drawerScope = rememberCoroutineScope()
    val navigate: (Destination) -> Unit = {
        registeringUniversal = false
        if (it == Destination.ABOUT) aboutSection = "about"
        if (it == Destination.SUPPORT) supportPolicy = null
        if (it != Destination.TESTS && it != Destination.STUDENT) focusedTestId = null
        if (it == Destination.CURRENT) newsPeriod = "daily"
        if (it == Destination.STUDY) studyClass = "All"
        if (it == Destination.COMPETITIVE) competitiveQuery = ""
        pushRoute(it)
    }
    val openStudentAuth: (Boolean) -> Unit = { register ->
        afterLogin = null
        navigate(Destination.STUDENT)
        registeringUniversal = register && studentSession != null && registrationFactory != null
    }
    LaunchedEffect(page, examLoginState) {
        if (page != Destination.STUDENT || examLoginState == StudentSessionState.SignedIn) registeringUniversal = false
    }
    val goBack: () -> Unit = {
        if (page == Destination.STUDENT && afterLogin != null) {
            val target = afterLogin
            afterLogin = null
            if (history().lastOrNull() == target) popHistory()
            // Cancel the login request without losing the selected test/filter.
            selected = target ?: Destination.PROFILE.name
        } else if (page == Destination.STUDENT && studentPanel != "overview") {
            studentPanel = "overview"
        } else {
            val target = popHistory() ?: parentDestination(page)
            if (target != Destination.TESTS) focusedTestId = null
            selected = target.name
            if (target == Destination.HOME) routeHistory = ""
        }
    }
    val requestStudentLogin: () -> Unit = {
        afterLogin = page.name
        navigate(Destination.STUDENT)
    }
    val openLearningLink: (String) -> Boolean = { link ->
        val address = if (link.startsWith("/") && !link.startsWith("//")) "https://krishansir.online$link" else link
        val target = runCatching { io.ktor.http.Url(address) }.getOrNull()
        if (target == null || target.protocol != io.ktor.http.URLProtocol.HTTPS || target.host != "krishansir.online" || target.port != 443 || target.user != null || target.password != null) false
        else {
            val path = target.encodedPath.trim('/')
            val schoolLevel = target.parameters["class"]?.removePrefix("class-")?.takeIf { it in (6..12).map { n -> n.toString() } }
            val examSlug = target.parameters["exam"]?.trim()?.lowercase()?.replace(' ', '-')
                ?.takeIf { it.matches(Regex("[a-z0-9][a-z0-9-]{0,62}")) }
            when (path) {
                "", "home" -> { navigate(Destination.HOME); true }
                "online-tests" -> {
                    focusedTestId = target.parameters["test"] ?: target.parameters["id"] ?: target.parameters["testId"]
                    testFilter = examSlug ?: schoolLevel?.let { "class-$it" } ?: "all"
                    navigate(Destination.TESTS); true
                }
                "all-exams", "competitive-exams" -> {
                    navigate(Destination.COMPETITIVE)
                    competitiveQuery = examSlug.orEmpty()
                    true
                }
                "classes" -> {
                    val level = target.parameters["class"]
                    if (level in (6..12).map { it.toString() }) { navigate(Destination.STUDY); studyClass = level ?: "All" }
                    else navigate(Destination.CLASSES)
                    true
                }
                "study-materials" -> { navigate(Destination.STUDY); studyClass = schoolLevel ?: "All"; true }
                "current-affairs" -> {
                    navigate(Destination.CURRENT)
                    newsPeriod = target.parameters["section"]?.takeIf { it in setOf("daily", "weekly", "monthly", "quarterly", "halfyearly", "yearly") || it in gkStudyModes } ?: "daily"
                    true
                }
                "results" -> { navigate(Destination.RESULTS); true }
                "student-dashboard" -> { navigate(Destination.STUDENT); true }
                "about" -> {
                    navigate(Destination.ABOUT)
                    aboutSection = target.parameters["section"]?.takeIf { it in setOf("educator","mission","facilities","achievements","team") } ?: "about"
                    true
                }
                "support", "contact" -> { navigate(Destination.SUPPORT); true }
                "help-centre", "exam-result-policy", "feedback", "grievance-redressal", "accessibility" -> {
                    navigate(Destination.SUPPORT)
                    supportPolicy = when(path) {
                        "help-centre" -> "help"
                        "exam-result-policy" -> "examPolicy"
                        "grievance-redressal" -> "grievance"
                        else -> path
                    }
                    true
                }
                else -> false
            }
        }
    }
    var headerSearchOpen by rememberSaveable { mutableStateOf(false) }
    var headerSearchQuery by rememberSaveable { mutableStateOf("") }
    fun closeSearch() {
        headerSearchOpen = false
        headerSearchQuery = ""
    }
    LaunchedEffect(page, drawer.currentValue, headerSearchOpen) {
        onExternalBack?.invoke(page != Destination.HOME || drawer.isOpen || headerSearchOpen)
    }
    var handledBackRequest by remember { mutableStateOf(backRequest) }
    LaunchedEffect(backRequest) {
        if (backRequest != handledBackRequest) {
            handledBackRequest = backRequest
            if (drawer.isOpen) drawer.close()
            else if (headerSearchOpen) closeSearch()
            else goBack()
        }
    }
    val noticeAuth = studentSession?.state?.collectAsState()?.value
    val lessonScope = rememberCoroutineScope()
    val lessonPositions = remember(studentSession, noticeAuth, lessonStorage) { LessonPositions() }
    var lessonReadAttempt by remember(lessonPositions) { mutableStateOf(0) }
    // Restore opted-in progress on the first signed-in home screen, before opening Videos.
    val needsLessons = page == Destination.HOME || page == Destination.VIDEOS
    LaunchedEffect(lessonPositions, needsLessons, lessonReadAttempt) {
        if (needsLessons && noticeAuth == StudentSessionState.SignedIn && lessonStorage != null) {
            val owner = studentSession.verifiedSession()?.userId ?: return@LaunchedEffect
            lessonPositions.connect(lessonStorage, owner, lessonScope)
        }
    }
    var latestUnread by remember(studentSession, notificationsFactory, noticeAuth) { mutableStateOf<Int?>(null) }
    var alertCount by remember(studentSession,noticeAuth) { mutableStateOf(0) }
    val noticeTracker = remember(studentSession,noticeAuth) { InAppNoticeTracker() }
    var resultConsent by remember(pushStore) {
        mutableStateOf(PushPreferenceCodec.decode(runCatching { pushStore?.read() }.getOrNull()).allows("result"))
    }
    val viewingResults = page == Destination.RESULTS
    val pollResults = androidUpdateForeground && !viewingResults &&
        page != Destination.TESTS && page != Destination.COMPETITIVE && page != Destination.TEACHER
    val resultTracker = remember(studentSession, noticeAuth, resultConsent, viewingResults) { InAppNoticeTracker() }
    var resultAlert by remember(resultTracker, pollResults) { mutableStateOf<ResultFocus?>(null) }
    var resultFocus by remember(studentSession, noticeAuth, resultConsent) { mutableStateOf<ResultFocus?>(null) }
    LaunchedEffect(viewingResults) { if (!viewingResults) resultFocus = null }
    LaunchedEffect(resultTracker, pollResults, resultsFactory) {
        if (!pollResults || !resultConsent || studentSession == null || resultsFactory == null ||
            noticeAuth != StudentSessionState.SignedIn) return@LaunchedEffect
        while (true) {
            val owner = studentSession.verifiedSession()
            if (owner == null || owner.isExpired()) {
                resultTracker.reset()
                resultAlert = null
            } else {
                val api = resultsFactory(owner)
                val history = try { api.history(includeTestDetails = false) } finally { api.close() }
                val prefs = PushPreferenceCodec.decode(runCatching { pushStore?.read() }.getOrNull())
                if (!prefs.allows("result") || owner.isExpired() ||
                    studentSession.verifiedSession()?.userId != owner.userId) {
                    resultTracker.reset()
                    resultAlert = null
                } else if (history is ResultResponse.Ok) {
                    val ids = resultTracker.newIds(owner.userId, readyResults(history.value), prefs)
                    resultAlert = if (ids.isEmpty()) null else ResultFocus(owner.userId, ids)
                }
            }
            kotlinx.coroutines.delay(90000L)
        }
    }
    LaunchedEffect(resultAlert) {
        if (resultAlert != null) { kotlinx.coroutines.delay(15000L); resultAlert = null }
    }
    val tappedTopic by PublicUpdateFeed.pendingTopic.collectAsState()
    val openTopic: (String) -> Unit = { topic ->
        PublicUpdateFeed.pendingTopic.compareAndSet(topic, null)
        when (topic) {
            "tests" -> { focusedTestId = null; testFilter = "all"; navigate(Destination.TESTS) }
            "study" -> navigate(Destination.STUDY)
            "current_affairs" -> navigate(Destination.CURRENT)
            else -> navigate(Destination.NOTIFICATIONS)
        }
    }
    LaunchedEffect(tappedTopic, page) {
        if (page == Destination.HOME) tappedTopic?.let { openTopic(it) }
    }
    val inboxOpen = page == Destination.NOTIFICATIONS
    LaunchedEffect(studentSession, notificationsFactory, noticeAuth, inboxOpen, androidUpdateForeground) {
        alertCount=0
        if(studentSession==null || notificationsFactory==null || noticeAuth!=StudentSessionState.SignedIn) {
            latestUnread=null
            return@LaunchedEffect
        }
        if(inboxOpen) {
            noticeTracker.reset()
            return@LaunchedEffect
        }
        if (!androidUpdateForeground) return@LaunchedEffect
        while(true) {
            val session=studentSession.verifiedSession()
            if(session==null||session.isExpired()) {
                latestUnread=null;alertCount=0;noticeTracker.reset()
            } else {
                val api=notificationsFactory(session)
                val rows=try{api.latestUnreadSources()}finally{api.close()}
                if(studentSession.verifiedSession()?.userId!=session.userId || session.isExpired() || rows==null) {
                    latestUnread=null;alertCount=0;noticeTracker.reset()
                } else {
                    latestUnread=rows.size
                    val prefs=PushPreferenceCodec.decode(runCatching{pushStore?.read()}.getOrNull())
                    val newCount=noticeTracker.observe(session.userId,rows,prefs)
                    if(!prefs.enabled)alertCount=0
                    else if(newCount>0)alertCount=newCount
                }
            }
            kotlinx.coroutines.delay(60000L)
        }
    }
    LaunchedEffect(alertCount) {
        if(alertCount>0){kotlinx.coroutines.delay(12000L);alertCount=0}
    }
    val displayedUnread = latestUnread.takeIf { noticeAuth == StudentSessionState.SignedIn }
    val appUpdates = rememberAndroidUpdates(androidVersionCode, androidApkTransfer, androidUpdateForeground)
    CompositionLocalProvider(LocalKsolLanguage provides appLanguage, LocalReadingProgress provides readingProgress, LocalBookmarks provides bookmarks, LocalStudyExporter provides (pdfExporter as? NativeStudyExporter), LocalStudyExportHistory provides exportHistory) {
    KsolTheme(darkMode = dark) {
        AndroidUpdatePrompt(appUpdates, androidUpdateForeground && !drawer.isOpen && (page == Destination.HOME || page == Destination.PROFILE || page == Destination.SETTINGS))
        ModalNavigationDrawer(
            drawerState = drawer,
            gesturesEnabled = drawer.isOpen,
            drawerContent = {
                KsolNavigationDrawer(page,
                    signedIn = noticeAuth == StudentSessionState.SignedIn,
                    canRegister = studentSession != null && registrationFactory != null,
                    openAccount = { register ->
                        openStudentAuth(register)
                        drawerScope.launch { drawer.close() }
                    },
                    openAccountPanel = { panel ->
                        navigate(Destination.STUDENT)
                        studentPanel = panel
                        drawerScope.launch { drawer.close() }
                    },
                    openAbout = { section ->
                        navigate(Destination.ABOUT)
                        aboutSection = section
                        drawerScope.launch { drawer.close() }
                    },
                    openSupportPolicy = { policy ->
                        navigate(Destination.SUPPORT)
                        supportPolicy = policy
                        drawerScope.launch { drawer.close() }
                    },
                    close = { drawerScope.launch { drawer.close() } },
                    navigate = { destination ->
                        navigate(destination)
                        drawerScope.launch { drawer.close() }
                    },
                    openNewsPeriod = { period ->
                        navigate(Destination.CURRENT)
                        newsPeriod = period
                        drawerScope.launch { drawer.close() }
                    },
                    openClass = { level ->
                        navigate(Destination.STUDY)
                        studyClass = level
                        drawerScope.launch { drawer.close() }
                    },
                    openExam = { query ->
                        navigate(Destination.COMPETITIVE)
                        competitiveQuery = query
                        drawerScope.launch { drawer.close() }
                    })
            }
        ) {
        val chromeBg = KsolBrand.chromeContainer(dark)
        val navSelectedIcon = KsolBrand.navSelectedIcon(dark)
        LaunchedEffect(page) {
            if (page != Destination.HOME) closeSearch()
        }
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            topBar = {
                TopAppBar(
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                            ApprovedHeaderLogo()
                            Column(Modifier.weight(1f)) {
                                Text("KSOL", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1)
                                Text("Krishan Sir Online Learning", style = MaterialTheme.typography.labelSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = chromeBg,
                        titleContentColor = Color.White,
                        navigationIconContentColor = Color.White,
                        actionIconContentColor = Color.White
                    ),
                    actions = {
                        val searchLabel = ksolText("Search learning content", "अध्ययन सामग्री खोजें")
                        IconButton(
                            onClick = { if (headerSearchOpen) closeSearch() else headerSearchOpen = true },
                            modifier = Modifier.semantics { contentDescription = searchLabel }
                        ) {
                            KsolSearchIcon(color = Color.White, size = 20.dp)
                        }
                        TextButton(
                            onClick = { changeAppearance(theme, if (appLanguage.value == "hi") "en" else "hi") },
                            colors = ButtonDefaults.textButtonColors(contentColor = Color.White),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                            modifier = Modifier.semantics {
                                contentDescription = if (appLanguage.value == "hi") "Switch language to English" else "भाषा हिंदी में बदलें"
                            }
                        ) { Text(if (appLanguage.value == "hi") "EN" else "हिंदी") }
                        IconButton(
                            onClick = { navigate(Destination.NOTIFICATIONS) },
                            modifier = Modifier.semantics {
                                contentDescription = when {
                                    appLanguage.value == "hi" && displayedUnread != null -> "सूचनाएँ, नवीनतम 50 में $displayedUnread अपठित"
                                    appLanguage.value == "hi" -> "सूचनाएँ"
                                    displayedUnread != null -> "Notifications, $displayedUnread unread in latest 50"
                                    else -> "Notifications"
                                }
                            }
                        ) {
                            Box(Modifier.size(KsolSpace.touch), contentAlignment = Alignment.Center) {
                                BadgedBox(badge = {
                                    if (displayedUnread != null && displayedUnread > 0)
                                        Badge { Text(displayedUnread.toString()) }
                                }) { NavIcon(Destination.NOTIFICATIONS) }
                            }
                        }
                    },
                    navigationIcon = {
                        val menuLabel = ksolText("Open navigation menu", "नेविगेशन मेनू खोलें")
                        IconButton(
                            onClick = { drawerScope.launch { drawer.open() } },
                            modifier = Modifier.semantics { contentDescription = menuLabel }
                        ) {
                            Canvas(Modifier.size(24.dp)) {
                                val stroke = 2.dp.toPx()
                                for (y in listOf(.25f, .5f, .75f))
                                    drawLine(
                                        Color.White,
                                        Offset(size.width * .12f, size.height * y),
                                        Offset(size.width * .88f, size.height * y),
                                        strokeWidth = stroke
                                    )
                            }
                        }
                    }
                )
            },
            bottomBar = {
                NavigationBar(containerColor = chromeBg) {
                    tabs.forEach { item ->
                        NavigationBarItem(
                            selected = activeTab == item,
                            onClick = {
                                if (item != page) {
                                    afterLogin = null
                                    if (item == Destination.TESTS) { focusedTestId = null; testFilter = "all" }
                                    navigate(item)
                                    routeHistory = if (item == Destination.HOME) "" else Destination.HOME.name
                                }
                            },
                            icon = { NavIcon(item) },
                            label = {
                                Text(
                                    if (item == Destination.CURRENT) ksolText("Updates", "अपडेट") else item.localizedLabel(),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = navSelectedIcon,
                                selectedTextColor = Color.White,
                                unselectedIconColor = KsolBrand.navUnselected,
                                unselectedTextColor = KsolBrand.navUnselected,
                                indicatorColor = KsolBrand.navIndicator
                            )
                        )
                    }
                }
            }
        ) { insets ->
            key(page, if (page == Destination.STUDENT) studentPanel else "") {
                val pageScroll = rememberScrollState()
                LaunchedEffect(headerSearchOpen) { if (headerSearchOpen) pageScroll.scrollTo(0) }
                Column(
                    Modifier.fillMaxSize().padding(insets).consumeWindowInsets(insets).verticalScroll(pageScroll),
                    verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                ) {
                    if (headerSearchOpen) {
                        Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                            Column(
                                Modifier.padding(horizontal = KsolSpace.md, vertical = KsolSpace.sm),
                                verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                                    KsolSearchField(
                                        value = headerSearchQuery,
                                        onValueChange = { headerSearchQuery = it },
                                        placeholder = ksolText("Search KSOL", "KSOL में खोजें"),
                                        modifier = Modifier.weight(1f)
                                    )
                                    TextButton(onClick = { closeSearch() }) {
                                        Text(ksolText("Close", "बंद"))
                                    }
                                }
                                if (headerSearchQuery.isNotBlank()) {
                                    NativeLearningSearch(
                                        query = headerSearchQuery,
                                        catalog = catalog,
                                        pages = studyPages,
                                        openTest = { id ->
                                            closeSearch()
                                            focusedTestId = id
                                            testFilter = "all"
                                            navigate(Destination.TESTS)
                                        }
                                    )
                                }
                            }
                        }
                    }
                    val pendingResults = resultAlert
                    if (pendingResults != null && resultConsent && pollResults && noticeAuth == StudentSessionState.SignedIn) {
                        Surface(
                            Modifier.fillMaxWidth().padding(horizontal = KsolSpace.md, vertical = 4.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = MaterialTheme.shapes.medium
                        ) {
                            Row(Modifier.padding(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
                                Text(ksolText("New results: ", "नए परिणाम: ") + pendingResults.ids.size, Modifier.weight(1f))
                                TextButton(onClick = { resultFocus = pendingResults; resultAlert = null; navigate(Destination.RESULTS) }) {
                                    Text(ksolText("View", "देखें"))
                                }
                                TextButton(onClick = { resultAlert = null }) { Text(ksolText("Dismiss", "हटाएँ")) }
                            }
                        }
                    }
                    // Never unmount an open examination or form because an OS alert was tapped.
                    tappedTopic?.takeIf { page != Destination.HOME }?.let { topic ->
                        OutlinedCard(Modifier.fillMaxWidth().padding(horizontal = KsolSpace.md)) {
                            Row(Modifier.fillMaxWidth().padding(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
                                Text(ksolText("New updates", "नए अपडेट"), Modifier.weight(1f))
                                TextButton(onClick = { openTopic(topic) }) { Text(ksolText("Open", "खोलें")) }
                                TextButton(onClick = { PublicUpdateFeed.pendingTopic.compareAndSet(topic, null) }) {
                                    Text(ksolText("Dismiss", "हटाएँ"))
                                }
                            }
                        }
                    }
                    if (alertCount > 0 && noticeAuth == StudentSessionState.SignedIn && !inboxOpen) {
                        Surface(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = KsolSpace.md, vertical = 4.dp),
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = MaterialTheme.shapes.medium
                        ) {
                            Row(Modifier.padding(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
                                Text(ksolText("New inbox updates: ", "नई सूचनाएँ: ") + alertCount, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                                TextButton(onClick = { alertCount = 0; navigate(Destination.NOTIFICATIONS) }) { Text(ksolText("Open", "खोलें")) }
                                TextButton(onClick = { alertCount = 0 }) { Text(ksolText("Dismiss", "हटाएँ")) }
                            }
                        }
                    }
                    if (page == Destination.HOME && !headerSearchOpen) {
                        WebsiteTopPoster(publicHome ?: catalog, openLearningLink)
                    }
                    if (page != Destination.HOME || !headerSearchOpen) BoxWithConstraints(Modifier.fillMaxWidth()) {
                        val horizontalPadding = if (maxWidth < 360.dp) KsolSpace.sm else KsolSpace.md
                        val availableWidth = minOf(maxWidth - horizontalPadding * 2, KsolSpace.contentMax)
                        Column(
                            Modifier.padding(horizontal = horizontalPadding, vertical = KsolSpace.pageY)
                                .widthIn(max = KsolSpace.contentMax).fillMaxWidth().align(Alignment.TopCenter),
                            verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                        ) {
                            if (page == Destination.HOME) {
                                if (!guestEntryDismissed && (noticeAuth == StudentSessionState.SignedOut || noticeAuth == null)) {
                                    GuestEntryPanel(
                                        canRegister = studentSession != null && registrationFactory != null,
                                        openAccount = openStudentAuth,
                                        continueAsGuest = { guestEntryDismissed = true }
                                    )
                                }
                                SignatureHome(
                                    availableWidth = availableWidth,
                                    navigate = navigate,
                                    connected = catalog != null,
                                    catalog = catalog,
                                    studyPages = studyPages,
                                    signedIn = noticeAuth == StudentSessionState.SignedIn,
                                    lastLessonMs = lessonPositions.lastWatched()?.third,
                                    savedLessonCount = if (lessonPositions.enabled) lessonPositions.savedCount().coerceAtMost(10) else 0,
                                    openTest = { id -> focusedTestId = id; testFilter = "all"; navigate(Destination.TESTS) }
                                )
                                HomeAnnouncements(publicHome ?: catalog, openLearningLink)
                                HomeLatestTests(
                                    publicHome ?: catalog,
                                    openTests = { focusedTestId = null; testFilter = "all"; navigate(Destination.TESTS) },
                                    openTest = { id -> focusedTestId = id; testFilter = "all"; navigate(Destination.TESTS) }
                                )
                                HomeShowcase(
                                    catalog,
                                    studyPages,
                                    openStudy = { navigate(Destination.STUDY) },
                                    openNews = { navigate(Destination.CURRENT) },
                                    newsArchive = currentAffairs
                                )
                            } else {
                                if (page !in tabs) TextButton(onClick = goBack) { Text(ksolText("‹ Back", "‹ वापस")) }
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        page.localizedLabel(),
                                        style = if (page == Destination.TESTS || page == Destination.COMPETITIVE) MaterialTheme.typography.titleLarge else MaterialTheme.typography.headlineMedium,
                                        modifier = Modifier.semantics { heading() }
                                    )
                                    Text(
                                        page.localizedDescription(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (page == Destination.PROFILE) {
                                    listOf(Destination.STUDENT, Destination.RESULTS, Destination.NOTIFICATIONS, Destination.ABOUT, Destination.SUPPORT).forEach { item ->
                                        OutlinedCard(onClick = { navigate(item) }, modifier = Modifier.fillMaxWidth()) {
                                            Row(Modifier.padding(KsolSpace.md), verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(KsolSpace.md)) {
                                                Surface(color = MaterialTheme.colorScheme.primaryContainer,
                                                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                                    shape = MaterialTheme.shapes.small) {
                                                    Box(Modifier.size(KsolSpace.touch), contentAlignment = Alignment.Center) { NavIcon(item) }
                                                }
                                                Column(Modifier.weight(1f)) {
                                                    Text(item.localizedLabel(), style = MaterialTheme.typography.titleMedium)
                                                    Text(item.localizedDescription(), style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                                Text("›", style = MaterialTheme.typography.titleLarge)
                                            }
                                        }
                                    }
                                    OutlinedCard(onClick = { navigate(Destination.SETTINGS) }, modifier = Modifier.fillMaxWidth()) {
                                        Row(Modifier.padding(KsolSpace.lg), verticalAlignment = Alignment.CenterVertically) {
                                            Column(Modifier.weight(1f)) {
                                                Text(ksolText("Settings", "सेटिंग्स"), style = MaterialTheme.typography.titleMedium)
                                                Text(ksolText("Appearance and app updates", "डिजाइन और ऐप अपडेट"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                            Text("›", style = MaterialTheme.typography.titleLarge)
                                        }
                                    }
                                } else if (page == Destination.SETTINGS) {
                                    if (appUpdates != null) AndroidUpdatePanel(appUpdates)
                                    StudyCacheSettings(studyPages)
                                    StudyExportHistoryPanel(exportHistory)
                                    OutlinedCard(Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Text(ksolText("Installed app build", "इंस्टॉल किया गया ऐप बिल्ड"), style = MaterialTheme.typography.titleMedium)
                                            Text(MobileBuildIdentity.label, style = MaterialTheme.typography.bodyMedium)
                                            Text(ksolText("Commit: ", "कमिट: ") + MobileBuildIdentity.sha, style = MaterialTheme.typography.labelSmall)
                                            Text(ksolText("This identifies the code installed on this device, not the website's current version.", "यह इस डिवाइस पर इंस्टॉल कोड की पहचान है, वेबसाइट के वर्तमान संस्करण की नहीं।"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            HorizontalDivider()
                                            Text(ksolText("Configured native services","कॉन्फ़िगर की गई ऐप सेवाएँ"),style=MaterialTheme.typography.titleSmall)
                                            NativeCapabilityLine(ksolText("Public learning catalogue","सार्वजनिक अध्ययन सामग्री"),catalog!=null&&studyPages!=null)
                                            NativeCapabilityLine(ksolText("Student sign-in","विद्यार्थी लॉगिन"),studentSession!=null)
                                            NativeCapabilityLine(ksolText("Universal learner registration","सार्वभौमिक विद्यार्थी पंजीकरण"),registrationFactory!=null)
                                            NativeCapabilityLine(ksolText("Password reset (Email OTP)","पासवर्ड रीसेट (ईमेल OTP)"),studentSession!=null)
                                            NativeCapabilityLine(ksolText("Native examination start","ऐप में परीक्षा प्रारंभ"),examFactory!=null&&allowOfficialStart)
                                            NativeCapabilityLine(ksolText("Result and scorecard access","परिणाम एवं स्कोरकार्ड"),resultsFactory!=null)
                                            NativeCapabilityLine(ksolText("Notification inbox","सूचना इनबॉक्स"),notificationsFactory!=null)
                                            NativeCapabilityLine(ksolText("Native file export","फ़ाइल एक्सपोर्ट"),pdfExporter is NativeStudyExporter)
                                            NativeCapabilityLine(ksolText("Google sign-in handoff","Google लॉगिन"),studentBrowser!=null)
                                            Text(ksolText("Public alerts depend on device settings. Google OAuth requires verified App Links / Universal Links and an approved redirect allowlist.","सार्वजनिक अलर्ट डिवाइस सेटिंग पर निर्भर हैं। Google OAuth के लिए सत्यापित ऐप लिंक और अनुमत रीडायरेक्ट आवश्यक हैं।"),style=MaterialTheme.typography.labelSmall)
                                        }
                                    }
                                    Text(ksolText("Appearance", "डिजाइन"), style = MaterialTheme.typography.titleMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        listOf("System", "Light", "Dark").forEach { mode ->
                                            FilterChip(selected = theme == mode, onClick = { changeAppearance(mode, appLanguage.value) },
                                                label = { Text(when (mode) {
                                                    "Light" -> ksolText("Light", "लाइट")
                                                    "Dark" -> ksolText("Dark", "डार्क")
                                                    else -> ksolText("System", "सिस्टम")
                                                }) })
                                        }
                                    }
                                    Text(ksolText("App language", "ऐप की भाषा"), style = MaterialTheme.typography.titleMedium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        FilterChip(selected = appLanguage.value == "en", onClick = { changeAppearance(theme, "en") }, label = { Text("English") })
                                        FilterChip(selected = appLanguage.value == "hi", onClick = { changeAppearance(theme, "hi") }, label = { Text("हिंदी") })
                                    }
                                    TextButton(onClick = { changeAppearance("System", "en") }) {
                                        Text(ksolText("Reset appearance settings", "डिजाइन और भाषा रीसेट करें"))
                                    }
                                    if (appearanceWarning) Text(ksolText("Appearance changed, but could not be saved on this device.", "डिजाइन बदल गया, लेकिन डिवाइस पर सुरक्षित नहीं हो सका।"), color = MaterialTheme.colorScheme.error)
                                    OutlinedButton(onClick = { navigate(Destination.NOTIFICATIONS) }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Notifications", "सूचनाएँ")) }
                                    NativeWhatsAppSettings(studentSession,profileFactory) { requestStudentLogin() }
                                    OutlinedButton(onClick={navigate(Destination.ABOUT)},modifier=Modifier.fillMaxWidth()){Text(ksolText("Privacy, terms and help","गोपनीयता, नियम एवं सहायता"))}
                                } else if (page == Destination.TEACHER && teacherSession != null) {
                                    TeacherPortal(teacherSession,teacherBrowser)
                                    RegistrationEntry(false)
                                } else if (page == Destination.TEACHER) {
                                    TeacherWebsiteWorkspace()
                                    RegistrationEntry(false)
                                } else if (page == Destination.STUDENT) {
                                    val studentState = studentSession?.state?.collectAsState()?.value
                                    val verifiedStudent = studentState == StudentSessionState.SignedIn
                                    if(!verifiedStudent) {
                                        val canRegisterUniversal = studentSession != null && registrationFactory != null
                                        LoginScreen(
                                            student = true,
                                            controller = studentSession,
                                            browser = studentBrowser,
                                            openSupport = { navigate(Destination.SUPPORT) },
                                            onRegister = if (canRegisterUniversal) { { registeringUniversal = true } } else null
                                        )
                                        if (canRegisterUniversal) {
                                            OutlinedCard(Modifier.fillMaxWidth()) {
                                                Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                                                    Text(ksolText("New learner?", "नए शिक्षार्थी?"), style = MaterialTheme.typography.titleMedium)
                                                    Text(
                                                        ksolText(
                                                            "Universal registration for School Students, Competitive & Teaching Exam Aspirants, College/University, and General Learners.",
                                                            "स्कूली विद्यार्थी, प्रतियोगी एवं शिक्षण परीक्षा (HTET/CTET), कॉलेज/विश्वविद्यालय और सामान्य शिक्षार्थियों के लिए सार्वभौमिक पंजीकरण।"
                                                        ),
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    OutlinedButton(
                                                        enabled = studentState != StudentSessionState.Busy,
                                                        onClick = { registeringUniversal = true },
                                                        modifier = Modifier.fillMaxWidth()
                                                    ) {
                                                        Text(ksolText("Register as a learner", "नया विद्यार्थी पंजीकरण"))
                                                    }
                                                }
                                            }
                                            if (registeringUniversal) {
                                                val registrationClient = remember(registrationFactory) { registrationFactory() }
                                                DisposableEffect(registrationClient) { onDispose { registrationClient.close() } }
                                                NativeLearnerRegistration(
                                                    client = registrationClient,
                                                    browser = studentBrowser,
                                                    close = { registeringUniversal = false },
                                                    onSwitchToLogin = { registeringUniversal = false }
                                                )
                                            }
                                        } else {
                                            RegistrationEntry(true)
                                        }
                                        Text(ksolText("Sign in to access your personal learning dashboard.","व्यक्तिगत अध्ययन डैशबोर्ड के लिए लॉगिन करें।"),style=MaterialTheme.typography.bodyMedium)
                                        OutlinedButton(onClick={navigate(Destination.STUDY)},modifier=Modifier.fillMaxWidth()) {
                                            Text(ksolText("Browse public study material","सार्वजनिक अध्ययन सामग्री देखें"))
                                        }
                                    } else {
                                        var activeProfile by remember(studentSession) { mutableStateOf<OwnStudentProfile?>(null) }
                                        LaunchedEffect(studentSession, profileFactory, studentPanel) {
                                            val current = studentSession?.verifiedSession()
                                            if (current == null || profileFactory == null) {
                                                activeProfile = null
                                                return@LaunchedEffect
                                            }
                                            val api = profileFactory(current)
                                            try {
                                                val response = api.load()
                                                if (studentSession.verifiedSession()?.userId == current.userId && response is ProfileResponse.Verified) {
                                                    activeProfile = response.profile
                                                }
                                            } finally {
                                                api.close()
                                            }
                                        }
                                        StudentWorkspaceNavigation(studentPanel){studentPanel=it}
                                        when(studentPanel) {
                                            "learning" -> StudentReadingDashboard(catalog,studyPages)
                                            "revision" -> {
                                                MistakeNotebook(mistakes)
                                                NativeFlashcards(flashcards)
                                            }
                                            "saved" -> StudentBookmarks(catalog,studyPages) { id -> focusedTestId=id;testFilter="all";navigate(Destination.TESTS) }
                                            "performance" -> {
                                                StudentPerformanceDashboard(studentSession,resultsFactory) { navigate(Destination.RESULTS) }
                                            }
                                            "account" -> {
                                                StudentProfilePanel(studentSession,profileFactory,openClass={level->navigate(Destination.STUDY);studyClass=level},openSupport={navigate(Destination.SUPPORT)})
                                                OutlinedButton(onClick={navigate(Destination.SETTINGS)},modifier=Modifier.fillMaxWidth()){
                                                    Text(ksolText("Account settings","खाता सेटिंग्स"))
                                                }
                                                LoginScreen(student=true,controller=studentSession,browser=studentBrowser,openSupport={navigate(Destination.SUPPORT)})
                                            }
                                            else -> {
                                                val p = activeProfile
                                                if (p != null) {
                                                    val primaryLabel = when (p.category) {
                                                        "school" -> ksolText("Class ${p.classLevel ?: ""}", "कक्षा ${p.classLevel ?: ""}")
                                                        "competitive" -> ksolText("My exams", "मेरी परीक्षाएँ")
                                                        "higher" -> ksolText("Study", "अध्ययन")
                                                        else -> ksolText("Library", "पुस्तकालय")
                                                    }
                                                    StudentCategoryHeader(
                                                        name = p.name,
                                                        category = p.category,
                                                        classLevel = p.classLevel,
                                                        exams = p.exams,
                                                        course = p.course,
                                                        learningInterest = p.learningInterest,
                                                        primaryActionLabel = primaryLabel,
                                                        onPrimaryAction = {
                                                            when (p.category) {
                                                                "school" -> {
                                                                    navigate(Destination.STUDY)
                                                                    p.classLevel?.let { studyClass = it }
                                                                }
                                                                "competitive" -> {
                                                                    focusedTestId = null
                                                                    testFilter = p.exams.firstOrNull()?.lowercase()?.replace(Regex("[^a-z0-9]+"), "-")?.trim('-') ?: "competitive"
                                                                    navigate(Destination.TESTS)
                                                                }
                                                                "higher" -> { navigate(Destination.STUDY); studyClass = "All" }
                                                                else -> navigate(Destination.BOOKS)
                                                            }
                                                        }
                                                    )
                                                }
                                                StudentWorkspaceQuickAccess(
                                                    openStudy = {
                                                        navigate(Destination.STUDY)
                                                        studyClass = if (p?.category == "school" && p.classLevel != null) p.classLevel else "All"
                                                    },
                                                    openTests = {
                                                        focusedTestId = null
                                                        testFilter = when {
                                                            p?.category == "school" && p.classLevel != null -> "class-${p.classLevel}"
                                                            p?.category == "competitive" -> p.exams.firstOrNull()?.lowercase()?.replace(Regex("[^a-z0-9]+"), "-")?.trim('-') ?: "competitive"
                                                            else -> "all"
                                                        }
                                                        navigate(Destination.TESTS)
                                                    },
                                                    openGk = { navigate(Destination.CURRENT) },
                                                    openResults = { navigate(Destination.RESULTS) },
                                                    openNotifications = { navigate(Destination.NOTIFICATIONS) },
                                                    openSettings = { navigate(Destination.SETTINGS) },
                                                    openVideos = { navigate(Destination.VIDEOS) },
                                                    openBooks = { navigate(Destination.BOOKS) },
                                                    openCompetitive = {
                                                        navigate(Destination.COMPETITIVE)
                                                        competitiveQuery = p?.exams?.firstOrNull().orEmpty()
                                                    },
                                                    learnerCategory = p?.category
                                                )
                                                DailyStudyActivity(activity,catalog,studyPages,{navigate(Destination.STUDY)},{focusedTestId=null;testFilter="all";navigate(Destination.TESTS)})
                                            }
                                        }
                                    }
                                } else if (page == Destination.CLASSES) {
                                    SchoolClassDirectory { level -> navigate(Destination.STUDY); studyClass = level }
                                } else if (page == Destination.COMPETITIVE) {
                                    CompetitiveDirectory(competitiveQuery, catalog, pdfRenderer) { examId -> focusedTestId = null; testFilter = examId; navigate(Destination.TESTS) }
                                } else if (page == Destination.VIDEOS) {
                                    key(lessonPositions) { NativeMediaLibrary(catalog, lessonPositions) { lessonReadAttempt++ } }
                                } else if (page == Destination.BOOKS) {
                                    OfficialBookDirectory { level -> navigate(Destination.STUDY); studyClass = level }
                                } else if (page == Destination.ABOUT || page == Destination.SUPPORT) {
                                    if (page == Destination.ABOUT) NativeInstitutionalInformation(
                                        openSupport = { navigate(Destination.SUPPORT) }, initialSection = aboutSection,
                                        openFacility = { route ->
                                            when(route) {
                                                "classes" -> navigate(Destination.CLASSES)
                                                "exams" -> navigate(Destination.COMPETITIVE)
                                                "materials" -> navigate(Destination.STUDY)
                                                "tests" -> navigate(Destination.TESTS)
                                                "affairs" -> navigate(Destination.CURRENT)
                                                "studentDashboard" -> navigate(Destination.STUDENT)
                                                else -> Unit
                                            }
                                        })
                                    else if (supportPolicy != null) NativeInstitutionalInformation(
                                        openSupport = { navigate(Destination.SUPPORT) }, initialPolicy = true, initialPolicyId = supportPolicy ?: "help")
                                    else NativeSupportCenter(studentSession, supportFactory) { requestStudentLogin() }
                                } else if (page == Destination.STUDY) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                        OutlinedButton(onClick = { navigate(Destination.CLASSES) }, modifier = Modifier.weight(1f)) {
                                            Text(ksolText("Classes 6–12", "कक्षा 6–12"), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        OutlinedButton(onClick = { navigate(Destination.BOOKS) }, modifier = Modifier.weight(1f)) {
                                            Text(ksolText("Library", "पुस्तकालय"), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        OutlinedButton(onClick = { navigate(Destination.VIDEOS) }, modifier = Modifier.weight(1f)) {
                                            Text(ksolText("Videos", "वीडियो"), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                    }
                                    if (catalog != null && studyPages != null) StudyLibrary(catalog, studyPages, studyClass)
                                    else KsolEmptyState(title = ksolText("Study library is not connected in this build.", "इस बिल्ड में अध्ययन पुस्तकालय उपलब्ध नहीं है।"))
                                } else if (page == Destination.TESTS) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                        ElevatedCard(onClick = { focusedTestId = null; testFilter = "school" }, modifier = Modifier.weight(1f)) {
                                            Column(Modifier.padding(KsolSpace.md)) {
                                                Text(ksolText("School tests", "स्कूली टेस्ट"), style = MaterialTheme.typography.titleSmall)
                                                Text(ksolText("Class-wise ›", "कक्षावार ›"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                        ElevatedCard(onClick = { navigate(Destination.COMPETITIVE) }, modifier = Modifier.weight(1f)) {
                                            Column(Modifier.padding(KsolSpace.md)) {
                                                Text(ksolText("Competitive tests", "प्रतियोगी टेस्ट"), style = MaterialTheme.typography.titleSmall)
                                                Text(ksolText("Exam-wise ›", "परीक्षावार ›"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            }
                                        }
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                        FilterChip(testFilter == "all", { focusedTestId = null; testFilter = "all" }, label = { Text(ksolText("All", "सभी")) })
                                        FilterChip(testFilter == "school" || testFilter.startsWith("class-"), { focusedTestId = null; testFilter = "school" }, label = { Text(ksolText("School", "स्कूल")) })
                                        FilterChip(testFilter != "all" && testFilter != "school" && !testFilter.startsWith("class-"), { focusedTestId = null; testFilter = "competitive" }, label = { Text(ksolText("Competitive", "प्रतियोगी")) })
                                    }
                                    if (testFilter !in setOf("all", "school", "competitive")) Text(testFilter.replace('-', ' ').uppercase(), style = MaterialTheme.typography.labelLarge)
                                    OfficialExamPanel(studentSession, examFactory, catalog, allowOfficialStart,
                                        filter = testFilter, focusedTestId = focusedTestId,
                                        clearFocusedTest = { focusedTestId = null; testFilter = "all" },
                                        onLogin = { id -> focusedTestId = id; requestStudentLogin() },
                                        onResults = { navigate(Destination.RESULTS) })
                                } else if (page == Destination.CURRENT) {
                                    if (newsPeriod in gkStudyModes) NativeGkPractice(newsPeriod) { newsPeriod = "daily" }
                                    else CurrentAffairsScreen(currentAffairs, newsPeriod)
                                } else if (page == Destination.RESULTS) {
                                    ResultDashboard(studentSession, resultsFactory, pdfRenderer, pdfExporter,
                                        resumeTest = if (examFactory == null) null else { id ->
                                            focusedTestId = id
                                            testFilter = "all"
                                            navigate(Destination.TESTS)
                                        },
                                        focus = resultFocus, showAll = { resultFocus = null }) { requestStudentLogin() }
                                } else if (page == Destination.NOTIFICATIONS) {
                                    NotificationCenter(studentSession, notificationsFactory, catalog = catalog, pages = studyPages,
                                        onUnread = { latestUnread = it },
                                        openTest = { id -> focusedTestId = id; testFilter = "all"; navigate(Destination.TESTS) },
                                        openStudy = { navigate(Destination.STUDY) }) { requestStudentLogin() }
                                    PushSettings(pushStore, androidUpdateForeground, resultsFactory != null) { resultConsent = it }
                                    OutlinedCard(Modifier.fillMaxWidth()) {
                                        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                            Text(ksolText("Check latest learning updates", "नवीनतम अध्ययन अपडेट देखें"), style = MaterialTheme.typography.titleMedium)
                                            Text(ksolText("Open the live content directly. These links do not represent new push notifications.", "लाइव सामग्री सीधे खोलें। ये लिंक नई पुश सूचनाएँ नहीं दर्शाते।"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            OutlinedButton(onClick = { navigate(Destination.TESTS) }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Online tests", "ऑनलाइन टेस्ट")) }
                                            OutlinedButton(onClick = { navigate(Destination.STUDY) }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Study material", "अध्ययन सामग्री")) }
                                            OutlinedButton(onClick = { navigate(Destination.CURRENT) }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Daily current affairs", "दैनिक समसामयिकी")) }
                                            OutlinedButton(onClick = { navigate(Destination.RESULTS) }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("My results and scorecards", "मेरे परिणाम एवं स्कोरकार्ड")) }
                                        }
                                    }
                                } else {
                                    KsolEmptyState(
                                        title = ksolText("Not connected yet", "अभी कनेक्ट नहीं है"),
                                        message = ksolText("This development screen does not use live student, teacher or examination data.", "यह स्क्रीन लाइव विद्यार्थी, शिक्षक या परीक्षा डेटा का उपयोग नहीं करती।")
                                    )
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KsolNavigationDrawer(page: Destination, signedIn: Boolean, canRegister: Boolean,
    openAccount: (Boolean) -> Unit, openAccountPanel: (String) -> Unit,
    openAbout: (String) -> Unit, openSupportPolicy: (String) -> Unit,
    close: () -> Unit, navigate: (Destination) -> Unit,
    openClass: (String) -> Unit, openExam: (String) -> Unit, openNewsPeriod: (String) -> Unit) {
    var expanded by rememberSaveable { mutableStateOf("") }
    val scheme = MaterialTheme.colorScheme
    val hindi = LocalKsolLanguage.current.value == "hi"
    fun localized(label: String): String = if(!hindi) label else when(label) {
        "Home" -> "होम"
        "Classes" -> "कक्षाएँ"
        "All class resources" -> "सभी कक्षाओं की सामग्री"
        "Competitive Exams" -> "प्रतियोगी परीक्षाएँ"
        "All competitive exams" -> "सभी प्रतियोगी परीक्षाएँ"
        "Study Materials" -> "अध्ययन सामग्री"
        "PPT, PDF & study library" -> "PPT, PDF एवं अध्ययन पुस्तकालय"
        "Digital Library" -> "डिजिटल पुस्तकालय"
        "Video classes" -> "वीडियो कक्षाएँ"
        "Online Tests" -> "ऑनलाइन टेस्ट"
        "Published tests & attempts" -> "प्रकाशित टेस्ट एवं प्रयास"
        "Competitive preparation" -> "प्रतियोगी परीक्षा तैयारी"
        "Current Affairs" -> "समसामयिकी"
        "In-app news archive" -> "समाचार संग्रह"
        "Daily" -> "दैनिक"
        "Weekly" -> "साप्ताहिक"
        "Monthly" -> "मासिक"
        "Quarterly" -> "त्रैमासिक"
        "Half-yearly" -> "अर्धवार्षिक"
        "Yearly" -> "वार्षिक"
        "Static GK" -> "स्थायी सामान्य ज्ञान"
        "One Liner" -> "एक पंक्ति तथ्य"
        "MCQ Practice" -> "MCQ अभ्यास"
        "Exam-wise GK" -> "परीक्षावार सामान्य ज्ञान"
        "Revision / PDF" -> "रिवीजन / PDF"
        "My Account" -> "मेरा खाता"
        "Student Portal" -> "विद्यार्थी पोर्टल"
        "My Results & Scorecards" -> "मेरे परिणाम एवं स्कोरकार्ड"
        "Settings" -> "सेटिंग्स"
        "Notifications" -> "सूचनाएँ"
        "Appearance & App Updates" -> "डिजाइन एवं ऐप अपडेट"
        "About" -> "परिचय"
        "About KSOL" -> "KSOL परिचय"
        "About Krishan Sir" -> "कृष्ण सर का परिचय"
        "Vision & Mission" -> "दृष्टि एवं उद्देश्य"
        "Learning Facilities" -> "शैक्षणिक सुविधाएँ"
        "Qualifications & Achievements" -> "योग्यताएँ एवं उपलब्धियाँ"
        "Academic Team" -> "शैक्षणिक टीम"
        "Support" -> "सहायता"
        "Contact & Student Doubts" -> "संपर्क एवं विद्यार्थी शंका"
        "Technical Help & FAQ" -> "तकनीकी सहायता एवं प्रश्नोत्तर"
        "Exam & Result Support" -> "परीक्षा एवं परिणाम सहायता"
        "Feedback & Suggestions" -> "सुझाव एवं प्रतिक्रिया"
        "Complaint / Grievance" -> "शिकायत निवारण"
        "Accessibility Support" -> "सुगम्यता सहायता"
        "Student Login" -> "विद्यार्थी लॉगिन"
        "New Registration" -> "नया पंजीकरण"
        "My Dashboard" -> "मेरा डैशबोर्ड"
        "My Profile" -> "मेरी प्रोफाइल"
        "Account Settings" -> "खाता सेटिंग्स"
        "Welcome to KSOL" -> "KSOL में स्वागत है"
        "Free online education" -> "निःशुल्क ऑनलाइन शिक्षा"
        "Explore KSOL" -> "KSOL की सुविधाएँ"
        "Search tests, subjects and chapters" -> "टेस्ट, विषय और अध्याय खोजें"
        "Clear" -> "हटाएँ"
        "Learn · Practise · Succeed" -> "सीखें · अभ्यास करें · सफल हों"
        "Explore" -> "देखें"
        "Quick access" -> "त्वरित पहुँच"
        "Learning updates" -> "अध्ययन अपडेट"
        "Daily Current Affairs" -> "दैनिक समसामयिकी"
        "Read, revise and practise" -> "पढ़ें, दोहराएँ और अभ्यास करें"
        "All" -> "सभी"
        "School" -> "स्कूल"
        "Competitive" -> "प्रतियोगी"
        "Appearance" -> "डिजाइन"
        "Study material" -> "अध्ययन सामग्री"
        "Online tests" -> "ऑनलाइन टेस्ट"
        "My results and scorecards" -> "मेरे परिणाम एवं स्कोरकार्ड"
        else -> if(label.startsWith("Class ")) "कक्षा " + label.removePrefix("Class ") else label
    }
    ModalDrawerSheet(modifier = Modifier.widthIn(max = 310.dp), drawerContainerColor = scheme.surface) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(KsolSpace.sm),
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val drawerBg = KsolBrand.chromeContainer(LocalKsolDarkMode.current)
            Surface(color = drawerBg, contentColor = Color.White, shape = MaterialTheme.shapes.large,
                modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(KsolSpace.md), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    Column(Modifier.weight(1f)) {
                        Text(ksolText("Welcome to KSOL", "KSOL में स्वागत है"), style = MaterialTheme.typography.titleMedium)
                        Text(if (signedIn) ksolText("Student account", "विद्यार्थी खाता") else ksolText("Guest mode", "अतिथि मोड"), style = MaterialTheme.typography.bodySmall, color = KsolBrand.accentPeach)
                    }
                    val closeLabel = ksolText("Close navigation menu", "नेविगेशन मेनू बंद करें")
                    IconButton(onClick = close, modifier = Modifier.semantics { contentDescription = closeLabel }) {
                        Text("×", style = MaterialTheme.typography.headlineMedium)
                    }
                }
            }
            NavigationDrawerItem(label = { Text(ksolText("Home", "होम")) }, selected = page == Destination.HOME,
                icon = { NavIcon(Destination.HOME) }, onClick = { navigate(Destination.HOME) })
            HorizontalDivider()
            @Composable fun section(label: String, icon: Destination, content: @Composable () -> Unit) {
                NavigationDrawerItem(label = { Text(localized(label), style = MaterialTheme.typography.titleSmall) },
                    modifier = Modifier.semantics { contentDescription = localized(label) },
                    selected = expanded == label, icon = { NavIcon(icon) },
                    badge = { Text(if (expanded == label) "−" else "+") },
                    onClick = { expanded = if (expanded == label) "" else label })
                if (expanded == label) Column(Modifier.padding(start = 26.dp, end = 4.dp)) { content() }
            }
            @Composable fun item(label: String, action: () -> Unit) {
                TextButton(onClick = action, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                    .semantics { contentDescription = localized(label) }) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm),
                        verticalAlignment = Alignment.CenterVertically) {
                        Text("•", color = scheme.secondary)
                        Text(localized(label), Modifier.weight(1f), color = scheme.onSurface)
                        Text("›", color = scheme.onSurfaceVariant)
                    }
                }
            }
            section("Classes", Destination.CLASSES) {
                (6..12).forEach { level -> item("Class $level") { openClass(level.toString()) } }
                item("All class resources") { navigate(Destination.CLASSES) }
            }
            section("Study Materials", Destination.STUDY) {
                item("PPT, PDF & study library") { navigate(Destination.STUDY) }
                item("Digital Library") { navigate(Destination.BOOKS) }
                item("Video classes") { navigate(Destination.VIDEOS) }
            }
            section("Online Tests", Destination.TESTS) {
                item("Published tests & attempts") { navigate(Destination.TESTS) }
                item("Competitive preparation") { navigate(Destination.COMPETITIVE) }
            }
            section("Competitive Exams", Destination.COMPETITIVE) {
                examDirectory.forEach { exam ->
                    item(if (hindi) exam.hindi else exam.title) { openExam(exam.id) }
                }
                item("All competitive exams") { navigate(Destination.COMPETITIVE) }
            }
            section("Current Affairs", Destination.CURRENT) {
                item("In-app news archive") { navigate(Destination.CURRENT) }
                listOf("daily" to "Daily", "weekly" to "Weekly", "monthly" to "Monthly",
                    "quarterly" to "Quarterly", "halfyearly" to "Half-yearly", "yearly" to "Yearly").forEach { (sectionKey, title) ->
                    item(title) { openNewsPeriod(sectionKey) }
                }
                listOf("gk" to "Static GK", "one" to "One Liner", "mcq" to "MCQ Practice",
                    "exam" to "Exam-wise GK", "notes" to "Revision / PDF").forEach { (key, title) ->
                    item(title) { openNewsPeriod(key) }
                }
            }
            section("About", Destination.ABOUT) {
                item("About KSOL") { openAbout("about") }
                item("About Krishan Sir") { openAbout("educator") }
                item("Vision & Mission") { openAbout("mission") }
                item("Learning Facilities") { openAbout("facilities") }
                item("Qualifications & Achievements") { openAbout("achievements") }
                item("Academic Team") { openAbout("team") }
            }
            section("Support", Destination.SUPPORT) {
                item("Contact & Student Doubts") { navigate(Destination.SUPPORT) }
                item("Technical Help & FAQ") { openSupportPolicy("help") }
                item("Exam & Result Support") { openSupportPolicy("examPolicy") }
                item("Feedback & Suggestions") { openSupportPolicy("feedback") }
                item("Complaint / Grievance") { openSupportPolicy("grievance") }
                item("Accessibility Support") { openSupportPolicy("accessibility") }
            }
            section("My Account", Destination.PROFILE) {
                if (signedIn) {
                    item("My Dashboard") { openAccountPanel("overview") }
                    item("My Profile") { openAccountPanel("account") }
                    item("My Results & Scorecards") { navigate(Destination.RESULTS) }
                    item("Account Settings") { navigate(Destination.SETTINGS) }
                } else {
                    item("Student Login") { openAccount(false) }
                    if (canRegister) item("New Registration") { openAccount(true) }
                }
            }
            section("Settings", Destination.SETTINGS) {
                item("Notifications") { navigate(Destination.NOTIFICATIONS) }
                item("Appearance & App Updates") { navigate(Destination.SETTINGS) }
            }
            HorizontalDivider()
            Text("KSOL · Free Learning", modifier = Modifier.padding(KsolSpace.md),
                style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
        }
    }
}


@Composable
private fun GuestEntryPanel(canRegister: Boolean, openAccount: (Boolean) -> Unit, continueAsGuest: () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.sm), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
            Text(ksolText("Explore as a guest", "अतिथि के रूप में पढ़ें"), style = MaterialTheme.typography.titleMedium)
            Text(ksolText("Browse free content. Sign in for your dashboard, progress and results.",
                "निःशुल्क सामग्री देखें। डैशबोर्ड, प्रगति और परिणाम के लिए लॉगिन करें।"),
                style = MaterialTheme.typography.bodySmall)
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                if (maxWidth >= 320.dp) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                        Button(onClick = continueAsGuest, modifier = Modifier.weight(1f)) {
                            Text(ksolText("Continue as guest", "अतिथि के रूप में जारी रखें"))
                        }
                        OutlinedButton(onClick = { openAccount(false) }, modifier = Modifier.weight(1f)) {
                            Text(ksolText("Student login", "विद्यार्थी लॉगिन"))
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                        Button(onClick = continueAsGuest, modifier = Modifier.fillMaxWidth()) {
                            Text(ksolText("Continue as guest", "अतिथि के रूप में जारी रखें"))
                        }
                        OutlinedButton(onClick = { openAccount(false) }, modifier = Modifier.fillMaxWidth()) {
                            Text(ksolText("Student login", "विद्यार्थी लॉगिन"))
                        }
                    }
                }
            }
            if (canRegister) TextButton(onClick = { openAccount(true) }, modifier = Modifier.fillMaxWidth()) {
                Text(ksolText("New learner registration", "नया विद्यार्थी पंजीकरण"))
            }
        }
    }
}

@Composable
private fun SignatureHome(
    availableWidth: androidx.compose.ui.unit.Dp,
    navigate: (Destination) -> Unit,
    connected: Boolean,
    catalog: PublicCatalogClient?,
    studyPages: StudyPageClient?,
    signedIn: Boolean,
    lastLessonMs: Int?,
    savedLessonCount: Int,
    openTest: (String) -> Unit
) {
    var search by rememberSaveable { mutableStateOf("") }
    val scheme = MaterialTheme.colorScheme
    KsolSearchField(
        value = search,
        onValueChange = { search = it },
        placeholder = ksolText("Search tests, notes, videos", "टेस्ट, नोट्स, वीडियो खोजें")
    )
    if (search.isNotBlank()) {
        NativeLearningSearch(search, catalog, studyPages, openTest)
        return
    }
    Surface(
        color = scheme.primaryContainer,
        contentColor = scheme.onPrimaryContainer,
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(Modifier.padding(horizontal = KsolSpace.md, vertical = KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(ksolText("Free online education", "निःशुल्क ऑनलाइन शिक्षा"), style = MaterialTheme.typography.titleMedium)
                Text(ksolText("Learn · Practise · Succeed", "सीखें · अभ्यास करें · सफल हों"), style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = { navigate(Destination.STUDY) }) { Text(ksolText("Explore", "देखें")) }
        }
    }
    KsolSectionHeader(title = ksolText("Quick access", "त्वरित पहुँच"))
    val modules = remember {
        listOf(
            Destination.CLASSES, Destination.TESTS, Destination.STUDY, Destination.BOOKS,
            Destination.VIDEOS, Destination.CURRENT, Destination.COMPETITIVE, Destination.RESULTS
        )
    }
    val columns = if (availableWidth >= 660.dp) 4 else if (availableWidth >= 320.dp) 2 else 1
    modules.chunked(columns).forEach { group ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            group.forEach { item ->
                val tint = when (item) {
                    Destination.TESTS, Destination.COMPETITIVE -> scheme.secondaryContainer to scheme.onSecondaryContainer
                    Destination.CURRENT, Destination.VIDEOS -> scheme.tertiaryContainer to scheme.onTertiaryContainer
                    else -> scheme.primaryContainer to scheme.onPrimaryContainer
                }
                OutlinedCard(
                    onClick = { navigate(item) },
                    modifier = Modifier.weight(1f).heightIn(min = 112.dp),
                    shape = MaterialTheme.shapes.medium,
                    colors = CardDefaults.outlinedCardColors(containerColor = scheme.surface)
                ) {
                    Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Surface(color = tint.first, contentColor = tint.second, shape = MaterialTheme.shapes.small) {
                            Box(Modifier.size(40.dp), contentAlignment = Alignment.Center) { NavIcon(item) }
                        }
                        Text(
                            item.localizedLabel(),
                            style = MaterialTheme.typography.titleSmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            item.localizedDescription(),
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
            repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
        }
    }
    OutlinedCard(onClick = { navigate(Destination.STUDENT) }, modifier = Modifier.fillMaxWidth()) {
        Row(
            Modifier.padding(KsolSpace.md),
            horizontalArrangement = Arrangement.spacedBy(KsolSpace.md),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(color = scheme.primaryContainer, contentColor = scheme.onPrimaryContainer, shape = MaterialTheme.shapes.small) {
                Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) { NavIcon(Destination.STUDENT) }
            }
            Column(Modifier.weight(1f)) {
                Text(
                    if (signedIn) ksolText("My learning dashboard", "मेरा अध्ययन डैशबोर्ड")
                    else ksolText("My learning", "मेरा अध्ययन"),
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    if (signedIn) ksolText("Continue reading, revision and verified scorecards", "पढ़ाई जारी रखें, रिवीजन और सत्यापित स्कोरकार्ड देखें")
                    else ksolText("Sign in to open your personalized dashboard and progress", "व्यक्तिगत डैशबोर्ड और प्रगति के लिए लॉगिन करें"),
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant
                )
            }
            Text("›", style = MaterialTheme.typography.titleLarge)
        }
    }
    OutlinedCard(onClick = { navigate(Destination.VIDEOS) }, modifier = Modifier.fillMaxWidth()) {
        Row(
            Modifier.padding(KsolSpace.md),
            horizontalArrangement = Arrangement.spacedBy(KsolSpace.md),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(color = scheme.secondaryContainer, contentColor = scheme.onSecondaryContainer, shape = MaterialTheme.shapes.small) {
                Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) { NavIcon(Destination.VIDEOS) }
            }
            Column(Modifier.weight(1f)) {
                Text(ksolText("Video learning", "वीडियो अध्ययन"), style = MaterialTheme.typography.titleMedium)
                Text(
                    if (lastLessonMs != null && lastLessonMs > 0) {
                        val t = lessonTime(lastLessonMs)
                        if (savedLessonCount > 0) {
                            ksolText("Resume saved lesson at $t ($savedLessonCount saved)", "$t से जारी रखें ($savedLessonCount सहेजे गए)")
                        } else ksolText("Continue at $t in this session", "इस सत्र में $t से जारी रखें")
                    } else {
                        ksolText("Browse lessons, thumbnails and saved progress", "वीडियो पाठ, थंबनेल और सहेजी गई प्रगति देखें")
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant
                )
            }
            Text("›", style = MaterialTheme.typography.titleLarge)
        }
    }
    if (!connected) {
        Text(
            ksolText("Public catalogue unavailable in this build", "इस बिल्ड में सार्वजनिक कैटलॉग उपलब्ध नहीं है"),
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurfaceVariant
        )
    }
}


@OptIn(ExperimentalResourceApi::class)
@Composable
private fun ApprovedHeaderLogo() {
    var logo by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(Unit) {
        logo = try {
            Res.readBytes("files/branding/ksol-badge.png").decodeToImageBitmap()
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
          catch (_: Exception) { null }
    }
    logo?.let {
        Image(it, contentDescription = "Krishan Sir Online Learning logo",
            modifier = Modifier.size(42.dp), contentScale = ContentScale.Fit)
    }
}

@Composable
private fun NativeCapabilityLine(label:String,configured:Boolean){
    Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
        Text(label,Modifier.weight(1f),style=MaterialTheme.typography.bodySmall)
        Text(if(configured)ksolText("Configured","कॉन्फ़िगर")else ksolText("Unavailable","अनुपलब्ध"),
            style=MaterialTheme.typography.labelSmall,color=if(configured)MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Local cache controls never remove downloaded files or student account information. */
@Composable
private fun StudyCacheSettings(client: StudyPageClient?) {
    val scope = rememberCoroutineScope()
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.md),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            Text(ksolText("Storage & memory","स्टोरेज एवं मेमोरी"),style=MaterialTheme.typography.titleMedium)
            if (client == null) {
                Text(ksolText("Study cache unavailable in this build.","इस बिल्ड में अध्ययन कैश उपलब्ध नहीं है।"))
            } else {
                val usage by client.cacheUsage.collectAsState()
                var clearing by remember(client) { mutableStateOf(false) }
                val kib=(usage.bytes+1023)/1024
                Text(ksolText("Temporary page cache: ","अस्थायी पृष्ठ कैश: ")+kib+" KiB / 16384 KiB")
                LinearProgressIndicator(progress={usage.bytes.toFloat()/(16*1024*1024)},modifier=Modifier.fillMaxWidth())
                Text(ksolText("Cached pages: ","कैश में पृष्ठ: ")+usage.pages+" / 6",style=MaterialTheme.typography.bodySmall)
                OutlinedButton(enabled=!clearing && usage.pages>0,modifier=Modifier.fillMaxWidth(),onClick={
                    if (!clearing) {
                        clearing=true
                        scope.launch {
                            try { client.clearMemoryCache() } finally { clearing=false }
                        }
                    }
                }) { Text(ksolText("Clear temporary cache","अस्थायी कैश साफ करें")) }
                Text(ksolText("Cache is stored in RAM only. Clearing it does not remove saved files, login or exam records. Pages still need an internet publication check.","कैश केवल RAM में है। इसे साफ करने से डाउनलोड फ़ाइलें, लॉगिन या परीक्षा रिकॉर्ड नहीं हटते। पृष्ठ खोलने के लिए ऑनलाइन प्रकाशन जाँच आवश्यक है।"),style=MaterialTheme.typography.bodySmall)
            }
        }
    }
}
