package online.krishansir.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.*
import online.krishansir.shared.KsolApp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pdfRasterizer = AndroidPdfRasterizer(applicationContext)
        val pdfExporter = AndroidPdfExporter(this)
        val pushStore = AndroidPushPreferenceStore(applicationContext)
        setContent {
            var canNavigateBack by remember { mutableStateOf(false) }
            var backRequest by remember { mutableIntStateOf(0) }
            BackHandler(enabled = canNavigateBack) { backRequest++ }
            KsolApp(onExternalBack = { canNavigateBack = it }, backRequest = backRequest, rasterizer = pdfRasterizer, exporter = pdfExporter, pushStore = pushStore)
        }
    }
}
