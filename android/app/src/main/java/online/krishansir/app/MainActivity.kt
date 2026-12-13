package online.krishansir.app

import android.os.Bundle
import android.view.ViewGroup
import online.krishansir.shared.StartupReadyListener
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.*
import online.krishansir.shared.KsolApp

class MainActivity : ComponentActivity() {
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
        val splash = if (savedInstanceState == null) ClassroomSplashView(this) else null
        classroomSplash = splash
        setContent {
            var canNavigateBack by remember { mutableStateOf(false) }
            var backRequest by remember { mutableIntStateOf(0) }
            BackHandler(enabled = canNavigateBack) { backRequest++ }
            KsolApp(onExternalBack = { canNavigateBack = it }, backRequest = backRequest, rasterizer = pdfRasterizer, exporter = pdfExporter, pushStore = pushStore, androidVersionCode = installedVersion, androidApkTransfer = updater, androidUpdateForeground = updateForeground, studentVault = studentVault, startupReady = StartupReadyListener { splash?.finish() })
        }
        if (splash != null) addContentView(splash, ViewGroup.LayoutParams(-1, -1))
    }

    override fun onDestroy() {
        classroomSplash?.dispose()
        classroomSplash = null
        super.onDestroy()
    }
}
