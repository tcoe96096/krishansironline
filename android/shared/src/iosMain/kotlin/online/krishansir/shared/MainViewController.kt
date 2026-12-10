package online.krishansir.shared

import androidx.compose.ui.window.ComposeUIViewController
import online.krishansir.shared.auth.StudentRefreshVault
import online.krishansir.shared.notifications.PushPreferenceStore
import online.krishansir.shared.results.NativePdfRasterizer
import online.krishansir.shared.results.NativePdfExporter

fun MainViewController(rasterizer: NativePdfRasterizer? = null, exporter: NativePdfExporter? = null, pushStore: PushPreferenceStore? = null, studentVault: StudentRefreshVault? = null, startupReady: StartupReadyListener? = null) =
    ComposeUIViewController { KsolApp(rasterizer = rasterizer, exporter = exporter, pushStore = pushStore, studentVault = studentVault, startupReady = startupReady) }
