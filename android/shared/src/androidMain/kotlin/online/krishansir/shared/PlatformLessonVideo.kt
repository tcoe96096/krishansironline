package online.krishansir.shared

import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.runtime.*
import kotlinx.coroutines.delay
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

@Composable
internal actual fun PlatformLessonVideo(url: String, modifier: Modifier, resumeMs: Int, onPosition: (Int) -> Unit, onError: () -> Unit) {
    val error = rememberUpdatedState(onError)
    val report = rememberUpdatedState(onPosition)
    var prepared by remember { mutableStateOf<VideoView?>(null) }
    LaunchedEffect(prepared) {
        val view = prepared ?: return@LaunchedEffect
        while (true) {
            delay(1000L)
            if (view.isPlaying) {
                lessonCheckpoint(view.currentPosition.toLong(), view.duration.toLong())?.let(report.value)
            }
        }
    }
    AndroidView(factory = { context ->
        VideoView(context).apply {
            val controls = MediaController(context)
            controls.setAnchorView(this)
            setMediaController(controls)
            setOnErrorListener { _, _, _ -> prepared = null; controls.hide(); error.value(); true }
            setOnCompletionListener { report.value(0) }
            setOnPreparedListener { media ->
                val start = lessonCheckpoint(resumeMs.toLong(), media.duration.toLong()) ?: 0
                seekTo(start.coerceAtLeast(1))
                prepared = this
                controls.show(0)
            }
            setVideoURI(Uri.parse(url),mapOf("android-allow-cross-domain-redirect" to "0"))
        }
    }, modifier = modifier, onReset = null, onRelease = { view ->
        view.setOnPreparedListener(null)
        view.setOnCompletionListener(null)
        view.setOnErrorListener(null)
        view.stopPlayback() })
}
