package online.krishansir.shared

/** Native launch overlay is dismissed only after the first shared layout and frame. */
fun interface StartupReadyListener {
    fun onReady()
}
