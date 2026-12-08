package online.krishansir.shared.notifications

/** Device-local settings only, never stores user IDs or device tokens. */
interface PushPreferenceStore {
    fun read(): String?
    fun write(value: String): Boolean
}
internal object PushPreferenceCodec {
    fun encode(value: PushPreferences): String = "2:" + listOf(value.enabled,value.tests,value.studyMaterial,
        value.currentAffairs,value.results,value.announcements,value.practiceQuestions).joinToString("") { if(it) "1" else "0" }
    fun decode(value: String?): PushPreferences {
        if(value == null || !Regex("^(1:[01]{6}|2:[01]{7})$").matches(value)) return PushPreferences()
        val flags = value.substring(2).map { it == '1' }
        // Existing settings survive upgrades; the newly introduced category defaults off.
        return PushPreferences(flags[0],flags[1],flags[2],flags[3],flags[4],flags[5],flags.getOrElse(6) { false })
    }
}
