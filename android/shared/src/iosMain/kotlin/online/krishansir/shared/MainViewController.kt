package online.krishansir.shared

import androidx.compose.ui.window.ComposeUIViewController
import online.krishansir.shared.results.NativePdfRasterizer

fun MainViewController(rasterizer: NativePdfRasterizer? = null) =
    ComposeUIViewController { KsolApp(rasterizer = rasterizer) }
