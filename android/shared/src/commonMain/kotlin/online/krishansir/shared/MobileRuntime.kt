package online.krishansir.shared

import androidx.compose.runtime.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import io.ktor.client.engine.HttpClientEngine
import online.krishansir.shared.auth.*
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.exam.ExamDraftClient
import online.krishansir.shared.results.*
import online.krishansir.shared.notifications.*
import online.krishansir.shared.study.StudentDailyStudyPlannerService
import online.krishansir.shared.support.StudentSupportClient

/** Explicit integration entry for an approved isolated test environment.
 * Never call from the shipping default entry without a separate release decision.
 * A distinct engine is owned by each adapter. Optional student vault is explicitly injected.
 * No service-role key; default runtime remains memory-only.
 */
internal class MobileRuntime(
    private val config: MobileAuthConfig,
    private val engine: () -> HttpClientEngine,
    enableNews: Boolean = false,
    enableOfficialResume: Boolean = false,
    val enableOfficialStart: Boolean = false,
    studentVault: StudentRefreshVault? = null
) {
    init { require(!enableOfficialStart || enableOfficialResume) }
    private val auth = StudentAuthClient(config,engine())
    private val studentExchange = GoogleCodeExchangeClient(config,engine())
    val students = StudentSessionController(auth,GooglePkceFlow(config),studentExchange,
        studentVault?.let { VaultStudentRefreshStore(it) })
    private val initializationLock = Mutex()
    private var initialStudentCheckDone = false

    /** Only the configured runtime may restore; never duplicate refresh exchange on recomposition. */
    suspend fun initializeStudentSession() = initializationLock.withLock {
        if (!initialStudentCheckDone) {
            students.restoreStoredSession()
            initialStudentCheckDone = true
        }
    }

    /** Retry only a failed restore; never re-read a healthy or signed-out session.
     * The same lock serializes retries with startup. Server verification remains mandatory.
     */
    suspend fun retryStudentSessionRestore(): Boolean = initializationLock.withLock {
        if (!initialStudentCheckDone || students.state.value != StudentSessionState.Unavailable) return@withLock false
        students.restoreStoredSession()
    }

    private val teacherExchange = GoogleCodeExchangeClient(config,engine())
    private val teacherAccess = TeacherAccessClient(config,engine())
    val teachers = TeacherSessionController(GooglePkceFlow(config),teacherExchange,teacherAccess)
    val catalog = PublicCatalogClient(config,engine())
    val studyPages = StudyPageClient(config,engine())
    val news = if(enableNews) CurrentAffairsClient(engine()) else null
    val results: (VerifiedStudentSession) -> StudentResultClient = { session ->
        check(!session.isExpired())
        StudentResultClient(config,engine(),session)
    }
    val exams: ((VerifiedStudentSession)->ExamDraftClient)? = if(enableOfficialResume) { session ->
        check(!session.isExpired())
        ExamDraftClient(config,engine(),session)
    } else null
    val profiles: (VerifiedStudentSession)->StudentProfileClient = { session ->
        check(!session.isExpired())
        StudentProfileClient(config,engine(),session)
    }
    val notifications: (VerifiedStudentSession) -> StudentNotificationClient = { session ->
        check(!session.isExpired())
        StudentNotificationClient(config,engine(),session)
    }
    val studyPlanner: (VerifiedStudentSession) -> StudentDailyStudyPlannerService = { session ->
        check(!session.isExpired())
        StudentDailyStudyPlannerService(config,session,engine())
    }
    val support: (VerifiedStudentSession) -> StudentSupportClient = { session ->
        check(!session.isExpired())
        StudentSupportClient(config,session,engine())
    }
    /** Protected adapters are disposed by their respective screens.
     * The owner must sign out before closing or replacing the runtime.
     */
    fun close() {
        auth.close()
        studentExchange.close()
        teacherExchange.close()
        teacherAccess.close()
        catalog.close()
        studyPages.close()
        news?.close()
    }
}

@Composable
internal fun ConfiguredKsolApp(
    runtime: MobileRuntime,
    onExternalBack: ((Boolean) -> Unit)? = null,
    backRequest: Int = 0,
    rasterizer: NativePdfRasterizer? = null,
    exporter: NativePdfExporter? = null,
    pushStore: PushPreferenceStore? = null,
    teacherBrowser: GoogleBrowserHandoff? = null,
    studentBrowser: GoogleBrowserHandoff? = null
) {
    val scope = rememberCoroutineScope()
    val studentState by runtime.students.state.collectAsState()
    var retrying by remember(runtime) { mutableStateOf(false) }
    val renderer = remember(rasterizer) { rasterizer?.let { RasterizedPdfRenderer(it) } }
    key(runtime) {
        var ready by remember { mutableStateOf(false) }
        LaunchedEffect(runtime) {
            runtime.initializeStudentSession()
            ready = true
        }
        if (!ready) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        } else Column(Modifier.fillMaxSize()) {
            if (studentState == StudentSessionState.Unavailable) {
                Button(onClick = {
                    if (!retrying) {
                        retrying = true
                        scope.launch {
                            try { runtime.retryStudentSessionRestore() }
                            finally { retrying = false }
                        }
                    }
                }, enabled = !retrying, modifier = Modifier.fillMaxWidth()) {
                    Text(ksolText("Retry saved student login", "सहेजा हुआ विद्यार्थी लॉगिन पुनः प्रयास करें"))
                }
            }
            Box(Modifier.weight(1f)) {
                KsolContent(onExternalBack,backRequest,
            studentSession = runtime.students,
            teacherSession = runtime.teachers,
            teacherBrowser = teacherBrowser,
            studentBrowser = studentBrowser,
            profileFactory = runtime.profiles,
            examFactory = runtime.exams,
            allowOfficialStart = runtime.enableOfficialStart,
            catalog = runtime.catalog,
            studyPages = runtime.studyPages,
            resultsFactory = runtime.results,
            pdfRenderer = renderer,
            pdfExporter = exporter,
            notificationsFactory = runtime.notifications,
            studyPlannerFactory = runtime.studyPlanner,
            supportFactory = runtime.support,
            supportReceiptsEnabled = PublicHomeConfig.supportReceiptsEnabled,
            pushStore = pushStore,
            currentAffairs = runtime.news)
            }
        }
    }
}
