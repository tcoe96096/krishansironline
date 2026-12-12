package online.krishansir.shared

import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

@Composable
internal actual fun PlatformLessonVideo(url: String, modifier: Modifier, onError: () -> Unit) {
    val error = rememberUpdatedState(onError)
    AndroidView(factory = { context ->
        VideoView(context).apply {
            val controls = MediaController(context)
            controls.setAnchorView(this)
            setMediaController(controls)
            setOnErrorListener { _, _, _ -> error.value(); true }
            setOnPreparedListener { seekTo(1); controls.show(0) }
            setVideoURI(Uri.parse(url),mapOf("android-allow-cross-domain-redirect" to "0"))
        }
    }, modifier = modifier, onReset = null, onRelease = { view -> view.stopPlayback() })
}
