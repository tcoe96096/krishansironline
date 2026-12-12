package online.krishansir.shared.notifications

import kotlin.test.Test
import kotlin.test.assertEquals

class InAppNoticeTrackerTest {
    @Test fun baselineAndPreferences(){
        val tracker=InAppNoticeTracker()
        val prefs=PushPreferences(enabled=true,practiceQuestions=false)
        assertEquals(0,tracker.observe("a",mapOf("1" to "test"),prefs))
        assertEquals(1,tracker.observe("a",mapOf("1" to "test","2" to "material","3" to "question"),prefs))
        assertEquals(0,tracker.observe("a",mapOf("2" to "material"),prefs))
        assertEquals(0,tracker.observe("a",mapOf("1" to "test","2" to "material"),prefs))
        assertEquals(0,tracker.observe("b",mapOf("4" to "test"),prefs))
        assertEquals(0,tracker.observe("b",mapOf("5" to "test"),prefs.copy(enabled=false)))
        assertEquals(0,tracker.observe("b",mapOf("5" to "test"),prefs))
    }
}
