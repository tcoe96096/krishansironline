package online.krishansir.shared.notifications

import online.krishansir.shared.results.ResultAttempt
import kotlin.test.Test
import kotlin.test.assertEquals

class InAppNoticeTrackerTest {
    @Test fun newScoresArePrivateDeduplicatedAndAccountScoped() {
        val tracker = InAppNoticeTracker()
        val prefs = PushPreferences(enabled=true, results=true)
        val pending = ResultAttempt("a","test","submitted","start",null,null)
        val ready = pending.copy(score=0.0,total=10.0)
        val old = ready.copy(id="old")
        fun checkRows(account: String, vararg rows: ResultAttempt) =
            tracker.observe(account, readyResults(rows.toList()), prefs)
        assertEquals(0, checkRows("one", old, pending, ready.copy(status="in_progress")))
        assertEquals(1, checkRows("one", old, ready))
        assertEquals(0, checkRows("one", ready, old))
        assertEquals(0, checkRows("two", ready.copy(id="other")))
        tracker.reset()
        assertEquals(0, checkRows("one", old, ready))
    }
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
