package online.krishansir.shared.notifications

import kotlin.test.*

class PushPreferencesTest {
    @Test fun defaultsToNoDelivery() {
        assertFalse(PushPreferences().allows("test"))
        assertFalse(PushPreferences().allows("result"))
    }
    @Test fun individualCategoryAndUnknownDeny() {
        val preferences = PushPreferences(enabled=true,tests=false)
        assertFalse(preferences.allows("test"))
        assertTrue(preferences.allows("material"))
        assertFalse(preferences.allows("unknown"))
    }
}
