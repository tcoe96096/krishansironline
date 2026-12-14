package online.krishansir.shared

import androidx.compose.ui.window.ComposeUIViewController
import online.krishansir.shared.study.StudyExportHistoryStore
import online.krishansir.shared.catalog.PublicHeadlineStore
import platform.Foundation.NSUserDefaults
import online.krishansir.shared.auth.StudentRefreshVault
import online.krishansir.shared.notifications.PushPreferenceStore
import online.krishansir.shared.results.NativePdfRasterizer
import online.krishansir.shared.results.NativePdfExporter

fun MainViewController(rasterizer: NativePdfRasterizer? = null, exporter: NativePdfExporter? = null, pushStore: PushPreferenceStore? = null, studentVault: StudentRefreshVault? = null, startupReady: StartupReadyListener? = null, browserHost: online.krishansir.shared.auth.StudentBrowserHost? = null, lessonStorage: LessonStorage? = null) =
    ComposeUIViewController { KsolApp(studyExportStore = IosStudyExportStore, headlineStore = IosHeadlineStore, appearanceStore = IosAppearanceStore, lessonStorage = lessonStorage, browserHost = browserHost, rasterizer = rasterizer, exporter = exporter, pushStore = pushStore, studentVault = studentVault, startupReady = startupReady) }

private object IosAppearanceStore : AppAppearanceStore {
    private val defaults = NSUserDefaults.standardUserDefaults
    override fun read(): String? = defaults.stringForKey("ksol.appearance")
    override fun write(value: String): Boolean {
        defaults.setObject(value, forKey = "ksol.appearance")
        return defaults.stringForKey("ksol.appearance") == value
    }
}

private object IosHeadlineStore : PublicHeadlineStore {
    private val defaults = platform.Foundation.NSUserDefaults.standardUserDefaults
    override fun read(): String? = defaults.stringForKey("ksol.public.headlines")
    override fun write(value: String): Boolean {
        defaults.setObject(value, forKey = "ksol.public.headlines")
        return defaults.stringForKey("ksol.public.headlines") == value
    }
}

private object IosStudyExportStore : StudyExportHistoryStore {
    private val defaults = platform.Foundation.NSUserDefaults.standardUserDefaults
    override fun read(): String? = defaults.stringForKey("ksol.study.exports")
    override fun write(value: String): Boolean {
        defaults.setObject(value, forKey = "ksol.study.exports")
        return defaults.stringForKey("ksol.study.exports") == value
    }
}
