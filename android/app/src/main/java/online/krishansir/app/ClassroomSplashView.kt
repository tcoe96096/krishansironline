package online.krishansir.app

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.net.Uri
import android.view.Gravity
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView

/** Local-only native video. Missing or broken media leaves the approved logo visible. */
internal class ClassroomSplashView(context: Context) : LinearLayout(context) {
    private val bg = Color.rgb(215, 201, 220)
    private val purple = Color.rgb(76, 17, 126)
    private val orange = Color.rgb(196, 71, 8)
    private val video = TextureView(context)
    private val logo = ImageView(context)
    private val progress = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal)
    private val caption = TextView(context)
    private var player: MediaPlayer? = null
    private var surface: Surface? = null
    private var finished = false
    private var finishing = false
    private var progressAnimator: ValueAnimator? = null
    private var appReady = false
    private var videoDone = false
    private var renderedFrame = false
    private val firstFrameDeadline = Runnable { if (!renderedFrame && !videoDone) fallback() }
    private val playbackDeadline = Runnable { if (!videoDone) fallback() }

    init {
        orientation = VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(bg)
        isClickable = true
        isFocusable = true
        setOnApplyWindowInsetsListener { _, insets ->
            setPadding(0, insets.systemWindowInsetTop, 0, insets.systemWindowInsetBottom)
            insets
        }
        val artwork = FrameLayout(context)
        addView(artwork, LayoutParams(-1, 0, 1f))
        val id = resources.getIdentifier("ksol_approved_logo", "drawable", context.packageName)
        if (id != 0) logo.setImageResource(id)
        logo.scaleType = ImageView.ScaleType.FIT_CENTER
        artwork.addView(logo, FrameLayout.LayoutParams(dp(230), dp(230), Gravity.CENTER))
        val resource = resources.getIdentifier("ksol_classroom_intro", "raw", context.packageName)
        if (resource != 0) {
            video.alpha = 1f
            artwork.addView(video, FrameLayout.LayoutParams(-1, -1))
            logo.bringToFront()
            video.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
                    if (finished || finishing || videoDone) return
                    try {
                        surface = Surface(texture)
                        val p = MediaPlayer()
                        player = p
                        p.setSurface(surface)
                        p.setDataSource(context, Uri.parse("android.resource://"+context.packageName+"/"+resource))
                        p.setVolume(0f, 0f)
                        p.isLooping = false
                        p.setOnPreparedListener { if (!finished && !finishing && !videoDone) { fitVideo(); it.start() } }
                        p.setOnVideoSizeChangedListener { _, _, _ -> fitVideo() }
                        p.setOnInfoListener { _, what, _ ->
                            if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START && !finished) {
                                renderedFrame = true
                                removeCallbacks(firstFrameDeadline)
                                video.alpha = 1f
                                logo.visibility = View.INVISIBLE
                            }
                            false
                        }
                        p.setOnCompletionListener { markVideoDone() }
                        p.setOnErrorListener { _, _, _ -> fallback(); true }
                        p.prepareAsync()
                    } catch (_: Exception) { fallback() }
                }
                override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) = fitVideo()
                override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean { releaseMedia(); return true }
                override fun onSurfaceTextureUpdated(texture: SurfaceTexture) = Unit
            }
            postDelayed(firstFrameDeadline, 4000L)
            postDelayed(playbackDeadline, 15000L)
        } else {
            videoDone = true
        }
        caption.text = "Preparing your learning space"
        caption.textSize = 14f
        caption.setTextColor(purple)
        caption.gravity = Gravity.CENTER
        addView(caption, LayoutParams(-1, dp(36)))
        progress.isIndeterminate = true
        progress.indeterminateTintList = ColorStateList.valueOf(orange)
        progress.progressTintList = ColorStateList.valueOf(purple)
        progress.progressBackgroundTintList = ColorStateList.valueOf(Color.rgb(223, 210, 239))
        val line = LayoutParams(-1, dp(12)).apply { setMargins(dp(46), dp(4), dp(46), dp(30)) }
        addView(progress, line)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density + .5f).toInt()

    private fun fitVideo() {
        val p = player ?: return
        val w = video.width.toFloat()
        val h = video.height.toFloat()
        val vw = p.videoWidth.toFloat()
        val vh = p.videoHeight.toFloat()
        if (w <= 0 || h <= 0 || vw <= 0 || vh <= 0) return
        val scale = minOf(w/vw, h/vh)
        video.setTransform(Matrix().apply { setScale(vw*scale/w, vh*scale/h, w/2, h/2) })
    }

    private fun releaseMedia() {
        player?.release()
        player = null
        surface?.release()
        surface = null
    }

    private fun fallback() {
        releaseMedia()
        video.alpha = 0f
        logo.visibility = View.VISIBLE
        markVideoDone()
    }

    private fun markVideoDone() {
        if (finished || videoDone) return
        videoDone = true
        removeCallbacks(firstFrameDeadline)
        removeCallbacks(playbackDeadline)
        dismissIfReady()
    }

    // Readiness completes the real loading line, not the intro playback.
    fun finish() {
        if (finished || appReady) return
        appReady = true
        caption.text = "Welcome to Krishan Sir Online Learning"
        progress.isIndeterminate = false
        progress.max = 100
        progressAnimator = ValueAnimator.ofInt(0, 100).apply {
            duration = 140L
            addUpdateListener { progress.progress = it.animatedValue as Int }
            start()
        }
        dismissIfReady()
    }

    private fun dismissIfReady() {
        if (finished || finishing || !appReady || !videoDone) return
        finishing = true
        animate().alpha(0f).setDuration(220L).withEndAction {
            dispose()
            (parent as? ViewGroup)?.removeView(this)
        }.start()
    }

    fun dispose() {
        if (finished) return
        finished = true
        removeCallbacks(firstFrameDeadline)
        removeCallbacks(playbackDeadline)
        progressAnimator?.cancel()
        animate().cancel()
        releaseMedia()
    }
}
