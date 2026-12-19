package online.krishansir.shared

import androidx.compose.runtime.*
import kotlinx.coroutines.delay
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.UIKitViewController
import kotlinx.cinterop.ExperimentalForeignApi
import platform.AVFoundation.*
import platform.CoreMedia.CMTimeGetSeconds
import platform.CoreMedia.CMTimeMake
import platform.AVKit.AVPlayerViewController
import platform.Foundation.NSURL

@OptIn(ExperimentalForeignApi::class)
@Composable
internal actual fun PlatformLessonVideo(url: String, modifier: Modifier, resumeMs: Int, onPosition: (Int) -> Unit, onError: () -> Unit) {
    val source = remember(url) { NSURL.URLWithString(url) }
    if (source == null) {
        LaunchedEffect(url) { onError() }
        return
    }
    val native = remember(url) { AVPlayer.playerWithURL(source) }
    val report = rememberUpdatedState(onPosition)
    val failed = rememberUpdatedState(onError)
    LaunchedEffect(native) {
        var pendingSeek = resumeMs > 0
        var played = false
        while (true) {
            val item = native.currentItem
            if (native.error != null || item?.error != null) {
                native.pause()
                failed.value()
                break
            }
            if (item != null) {
                val duration = CMTimeGetSeconds(item.duration)
                if (duration.isFinite() && duration > 0) {
                    val total = (duration * 1000).toLong()
                    if (pendingSeek) {
                        pendingSeek = false
                        val start = lessonCheckpoint(resumeMs.toLong(), total) ?: 0
                        if (start > 0) native.seekToTime(CMTimeMake(start.toLong(), 1000))
                    } else if (native.rate > 0f || played) {
                        if (native.rate > 0f) played = true
                        val position = CMTimeGetSeconds(native.currentTime())
                        if (position.isFinite()) lessonCheckpoint((position * 1000).toLong(), total)?.let(report.value)
                    }
                }
            }
            delay(if (pendingSeek) 250L else 1000L)
        }
    }
    UIKitViewController(factory = {
        AVPlayerViewController().apply {
            player = native
            showsPlaybackControls = true
            allowsPictureInPicturePlayback = false
        }
    }, modifier = modifier, onRelease = { controller ->
        // Detach the native AVPlayer when the viewer is disposed.
        native.pause()
        controller.player = null
    })
}
