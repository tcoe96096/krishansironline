package online.krishansir.shared.notifications

/** Local preference model for future platform push registration. Default deny. */
internal data class PushPreferences(
    val enabled: Boolean = false,
    val tests: Boolean = true,
    val studyMaterial: Boolean = true,
    val currentAffairs: Boolean = true,
    val results: Boolean = false,
    val announcements: Boolean = true,
    val practiceQuestions: Boolean = false
) {
    fun allows(category: String): Boolean = enabled && when(category) {
        "test" -> tests
        "material" -> studyMaterial
        "question" -> practiceQuestions
        "current_affairs" -> currentAffairs
        "result" -> results
        "manual", "notice" -> announcements
        else -> false
    }
}
