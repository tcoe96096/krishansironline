package online.krishansir.shared

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitViewController
import kotlinx.cinterop.ExperimentalForeignApi
import platform.AVFoundation.AVPlayer
import platform.AVKit.AVPlayerViewController
import platform.Foundation.NSURL

@OptIn(ExperimentalForeignApi::class)
@Composable
internal actual fun PlatformLessonVideo(url: String, modifier: Modifier, onError: () -> Unit) {
    UIKitViewController(factory = {
        AVPlayerViewController().apply {
            player = AVPlayer.playerWithURL(NSURL.URLWithString(url)!!)
            showsPlaybackControls = true
            allowsPictureInPicturePlayback = false
        }
    }, modifier = modifier, onRelease = { controller ->
        (controller.player as? AVPlayer)?.let { player -> player.rate = 0f }
        controller.player = null
    })
}
