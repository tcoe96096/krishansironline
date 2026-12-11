package online.krishansir.app

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.graphics.ImageDecoder
import android.graphics.drawable.AnimatedImageDrawable
import android.graphics.drawable.Animatable2
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.annotation.WorkerThread
import android.util.Log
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
    private val motion = ImageView(context)
    private var animatedBackup: AnimatedImageDrawable? = null
    private var backupActive = false
    private var frameCount = 0
    private val backupDeadline = Runnable { markVideoDone() }
    private val mainHandler = Handler(Looper.getMainLooper())
    private val decodeDeadline = Runnable {
        Log.w("KSOLStartup", "Animated backup decode timed out")
        logo.visibility = View.VISIBLE
        markVideoDone()
    }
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
        // Compile-time resource reference: packaging must include the actual clip.
        val resource = R.raw.ksol_classroom_intro
        if (resource != 0) {
            video.alpha = 1f
            artwork.addView(video, FrameLayout.LayoutParams(-1, -1))
            motion.scaleType = ImageView.ScaleType.FIT_CENTER
            motion.visibility = View.INVISIBLE
            artwork.addView(motion, FrameLayout.LayoutParams(-1, -1))
            logo.bringToFront()
            video.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
                    if (finished || finishing || videoDone || backupActive) return
                    try {
                        surface = Surface(texture)
                        val p = MediaPlayer()
                        player = p
                        p.setSurface(surface)
                        resources.openRawResourceFd(resource).use { fd ->
                            requireNotNull(fd) { "Missing uncompressed startup MP4" }
                            p.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
                        }
                        p.setVolume(0f, 0f)
                        p.isLooping = false
                        p.setOnPreparedListener {
                            if (!finished && !finishing && !videoDone && !backupActive) {
                                fitVideo()
                                try {
                                    it.start()
                                    Log.i("KSOLStartup", "MP4 player started")
                                } catch (e: Exception) {
                                    Log.w("KSOLStartup", "MP4 start failed", e)
                                    fallback()
                                }
                            }
                        }
                        p.setOnVideoSizeChangedListener { _, _, _ -> fitVideo() }
                        p.setOnInfoListener { _, what, _ ->
                            if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) showVideoFrame()
                            false
                        }
                        p.setOnCompletionListener {
                            if (!backupActive) {
                                if (renderedFrame) {
                                    Log.i("KSOLStartup", "MP4 completed")
                                    markVideoDone()
                                } else fallback()
                            }
                        }
                        p.setOnErrorListener { _, what, extra ->
                            Log.w("KSOLStartup", "MP4 decoder error: $what/$extra")
                            fallback()
                            true
                        }
                        p.prepareAsync()
                    } catch (e: Exception) {
                        Log.w("KSOLStartup", "MP4 source or surface failed", e)
                        fallback()
                    }
                }
                override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) = fitVideo()
                override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean { releaseMedia(); return true }
                override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {
                    if (finished || videoDone || backupActive) return
                    if (texture.timestamp != 0L && runCatching { player?.isPlaying == true }.getOrDefault(false)) {
                        showVideoFrame()
                        frameCount++
                        if (frameCount == 3) Log.i("KSOLStartup", "MP4 moving frames confirmed")
                    }
                }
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

    private fun showVideoFrame() {
        if (finished || videoDone || backupActive || renderedFrame) return
        renderedFrame = true
        removeCallbacks(firstFrameDeadline)
        video.alpha = 1f
        logo.visibility = View.INVISIBLE
        Log.i("KSOLStartup", "MP4 first frame")
    }

    private fun releaseMedia() {
        player?.release()
        player = null
        surface?.release()
        surface = null
    }

    private fun fallback() {
        if (finished || videoDone || backupActive) return
        backupActive = true
        removeCallbacks(firstFrameDeadline)
        removeCallbacks(playbackDeadline)
        releaseMedia()
        video.alpha = 0f
        if (Build.VERSION.SDK_INT >= 28) {
            startAnimatedBackup()
            return
        }
        Log.w("KSOLStartup", "Animated backup unavailable; using launcher")
        logo.visibility = View.VISIBLE
        markVideoDone()
    }

    // ImageDecoder is a worker-thread API. Only attach/start the result on the UI thread.
    @android.annotation.TargetApi(28)
    private fun startAnimatedBackup() {
        postDelayed(decodeDeadline, 5000L)
        object : Thread("KSOL-intro-decode") {
            @WorkerThread
            override fun run() {
                val decoded = runCatching {
                    ImageDecoder.decodeDrawable(
                        ImageDecoder.createSource(resources, R.raw.ksol_classroom_motion)
                    ) as AnimatedImageDrawable
                }
                mainHandler.post {
                    removeCallbacks(decodeDeadline)
                    if (finished || videoDone || !backupActive) return@post
                    decoded.fold(
                        onSuccess = { attachAnimatedBackup(it) },
                        onFailure = {
                            Log.w("KSOLStartup", "Animated backup decode failed", it)
                            logo.visibility = View.VISIBLE
                            markVideoDone()
                        }
                    )
                }
            }
        }.start()
    }

    @android.annotation.TargetApi(28)
    private fun attachAnimatedBackup(drawable: AnimatedImageDrawable) {
        try {
            animatedBackup = drawable
            drawable.repeatCount = 0
            drawable.registerAnimationCallback(object : Animatable2.AnimationCallback() {
                override fun onAnimationEnd(drawable: Drawable?) {
                    Log.i("KSOLStartup", "Animated backup completed")
                    markVideoDone()
                }
            })
            motion.setImageDrawable(drawable)
            motion.visibility = View.VISIBLE
            logo.visibility = View.INVISIBLE
            drawable.start()
            Log.i("KSOLStartup", "Animated backup started")
            postDelayed(backupDeadline, 12000L)
        } catch (e: Exception) {
            Log.w("KSOLStartup", "Animated backup start failed", e)
            stopAnimatedBackup()
            motion.visibility = View.INVISIBLE
            logo.visibility = View.VISIBLE
            markVideoDone()
        }
    }

    private fun markVideoDone() {
        if (finished || videoDone) return
        videoDone = true
        removeCallbacks(decodeDeadline)
        removeCallbacks(backupDeadline)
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

    @android.annotation.TargetApi(28)
    private fun stopAnimatedBackup() {
        animatedBackup?.clearAnimationCallbacks()
        animatedBackup?.stop()
        animatedBackup = null
        motion.setImageDrawable(null)
    }

    fun dispose() {
        if (finished) return
        finished = true
        removeCallbacks(decodeDeadline)
        mainHandler.removeCallbacksAndMessages(null)
        removeCallbacks(backupDeadline)
        if (Build.VERSION.SDK_INT >= 28) stopAnimatedBackup()
        removeCallbacks(firstFrameDeadline)
        removeCallbacks(playbackDeadline)
        progressAnimator?.cancel()
        animate().cancel()
        releaseMedia()
    }
}
