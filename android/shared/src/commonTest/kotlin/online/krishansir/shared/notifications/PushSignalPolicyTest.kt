package online.krishansir.shared.notifications

import kotlin.test.*

class PushSignalPolicyTest {
    private val signal = mapOf("v" to "1", "kind" to "inbox_refresh", "category" to "test")
    private val consent = PushPreferences(enabled = true)
    @Test fun deliveryRequiresAllGates() {
        assertTrue(PushSignalPolicy.shouldRefresh(signal, consent, true, true, true))
        assertFalse(PushSignalPolicy.shouldRefresh(signal, consent, false, true, true))
        assertFalse(PushSignalPolicy.shouldRefresh(signal, consent, true, false, true))
        assertFalse(PushSignalPolicy.shouldRefresh(signal, consent, true, true, false))
        assertFalse(PushSignalPolicy.shouldRefresh(signal, PushPreferences(), true, true, true))
    }
    @Test fun rejectsPayloadContentAndUnknownCategory() {
        assertNull(PushSignalPolicy.requestedCategory(signal + ("url" to "https://example.invalid")))
        assertNull(PushSignalPolicy.requestedCategory(signal + ("score" to "40")))
        assertNull(PushSignalPolicy.requestedCategory(signal + ("category" to "unknown")))
        assertFalse(PushSignalPolicy.shouldRefresh(signal + ("category" to "question"), consent, true, true, true))
    }
}
