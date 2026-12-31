package online.krishansir.app

import android.os.Bundle
import android.view.ViewGroup
import online.krishansir.shared.StartupReadyListener
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.*
import online.krishansir.shared.KsolApp
import online.krishansir.shared.AppAppearanceStore
import online.krishansir.shared.study.StudyExportHistoryStore
import online.krishansir.shared.catalog.PublicHeadlineStore
import online.krishansir.shared.AppMemoryPressure

class MainActivity : ComponentActivity(), online.krishansir.shared.auth.StudentBrowserHost {
    override fun createMaterial() = GooglePkceMaterial.create().let {
        online.krishansir.shared.auth.BrowserPkceMaterial(it.verifier, it.challenge, it.nonce)
    }

    override fun launchBrowser(address: String): Boolean {
        val uri = android.net.Uri.parse(address)
        if (uri.scheme != "https" || uri.host?.endsWith(".supabase.co") != true ||
            uri.path != "/auth/v1/authorize") return false
        return runCatching {
            startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri)
                .addCategory(android.content.Intent.CATEGORY_BROWSABLE))
        }.isSuccess
    }

    private var classroomSplash: ClassroomSplashView? = null
    private var updateForeground by mutableStateOf(false)

    override fun onStart() {
        super.onStart()
        updateForeground = true
    }

    override fun onStop() {
        updateForeground = false
        super.onStop()
    }

    private fun handleUpdate(source: android.content.Intent) {
        if (source.action == android.content.Intent.ACTION_VIEW) {
            val uri = source.data ?: return
            val callback = source.dataString ?: return
            source.data = null
            if (uri.scheme == "https" && uri.host == "krishansir.online" &&
                uri.path == "/mobile-auth/callback" && uri.fragment == null) {
                online.krishansir.shared.auth.StudentBrowserReturn.receive(callback)
            }
            return
        }
        val topic = source.getStringExtra("ksol_public_topic") ?: return
        source.removeExtra("ksol_public_topic")
        online.krishansir.shared.PublicUpdateFeed.openTopic(topic)
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        handleUpdate(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) handleUpdate(intent)
        val pdfRasterizer = AndroidPdfRasterizer(applicationContext)
        val pdfExporter = AndroidPdfExporter(this)
        val pushStore = AndroidPushPreferenceStore(this)
        @Suppress("DEPRECATION")
        val installedVersion = packageManager.getPackageInfo(packageName, 0).versionCode
        val updater = KsolApkTransfer(this, installedVersion)
        val studentVault = SecureSessionVault(applicationContext)
        val lessonStorage = AndroidLessonStorage(applicationContext)
        val headlinePreferences = getSharedPreferences("ksol_public_headlines", MODE_PRIVATE)
        val headlineStore = object : PublicHeadlineStore {
            override fun read(): String? = headlinePreferences.getString("snapshot", null)
            override fun write(value: String): Boolean =
                headlinePreferences.edit().putString("snapshot", value).commit()
        }
        val exportPreferences = getSharedPreferences("ksol_study_exports", MODE_PRIVATE)
        val studyExportStore = object : StudyExportHistoryStore {
            override fun read(): String? = exportPreferences.getString("history", null)
            override fun write(value: String): Boolean =
                exportPreferences.edit().putString("history", value).commit()
        }
        val appearancePreferences = getSharedPreferences("ksol_appearance", MODE_PRIVATE)
        val appearanceStore = object : AppAppearanceStore {
            override fun read(): String? = appearancePreferences.getString("appearance", null)
            override fun write(value: String): Boolean =
                appearancePreferences.edit().putString("appearance", value).commit()
        }
        val splash = if (savedInstanceState == null) ClassroomSplashView(this) else null
        classroomSplash = splash
        setContent {
            var canNavigateBack by remember { mutableStateOf(false) }
            var backRequest by remember { mutableIntStateOf(0) }
            BackHandler(enabled = canNavigateBack) { backRequest++ }
            KsolApp(studyExportStore = studyExportStore, headlineStore = headlineStore, appearanceStore = appearanceStore, browserHost = this@MainActivity, onExternalBack = { canNavigateBack = it }, backRequest = backRequest, rasterizer = pdfRasterizer, exporter = pdfExporter, pushStore = pushStore, androidVersionCode = installedVersion, androidApkTransfer = updater, androidUpdateForeground = updateForeground, studentVault = studentVault, lessonStorage = lessonStorage, startupReady = StartupReadyListener { splash?.finish() })
        }
        if (splash != null) addContentView(splash, ViewGroup.LayoutParams(-1, -1))
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        // Running-low, UI-hidden and stronger platform trim signals.
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            AppMemoryPressure.trim()
        }
    }

    @Suppress("DEPRECATION")
    override fun onLowMemory() {
        super.onLowMemory()
        AppMemoryPressure.trim()
    }

    override fun onDestroy() {
        classroomSplash?.dispose()
        classroomSplash = null
        super.onDestroy()
    }
}
