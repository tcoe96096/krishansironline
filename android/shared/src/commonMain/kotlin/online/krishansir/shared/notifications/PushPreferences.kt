package online.krishansir.shared.notifications

/** Local preference model for future platform push registration. Default deny. */
internal data class PushPreferences(
    val enabled: Boolean = false,
    val tests: Boolean = true,
    val studyMaterial: Boolean = true,
    val currentAffairs: Boolean = true,
    val results: Boolean = true,
    val announcements: Boolean = true
) {
    fun allows(category: String): Boolean = enabled && when(category) {
        "test" -> tests
        "material" -> studyMaterial
        "current_affairs" -> currentAffairs
        "result" -> results
        "manual", "notice" -> announcements
        else -> false
    }
}
