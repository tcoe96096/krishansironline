package online.krishansir.shared.notifications

import kotlin.test.*

class PushPreferenceCodecTest {
    @Test fun roundTrip() {
        val value = PushPreferences(enabled=true,tests=false,results=false)
        assertEquals(value,PushPreferenceCodec.decode(PushPreferenceCodec.encode(value)))
    }
    @Test fun existingPreferencesMigrateWithoutNewCategoryConsent() {
        val migrated = PushPreferenceCodec.decode("1:101111")
        assertTrue(migrated.enabled)
        assertFalse(migrated.tests)
        assertFalse(migrated.practiceQuestions)
        assertEquals(migrated, PushPreferenceCodec.decode(PushPreferenceCodec.encode(migrated)))
    }
    @Test fun legacyResultBitNeverGrantsConsent() {
        for (old in listOf("1:111111", "2:1111111")) {
            val prefs = PushPreferenceCodec.decode(old)
            assertTrue(prefs.enabled)
            assertFalse(prefs.allows("result"))
        }
        val enabled = PushPreferences(enabled=true,results=true)
        assertEquals(enabled, PushPreferenceCodec.decode(PushPreferenceCodec.encode(enabled)))
        assertFalse(enabled.copy(enabled=false).allows("result"))
    }
    @Test fun invalidDataFailsClosed() {
        listOf(null,"","2:111111","1:11111","1:1x1111").forEach {
            assertFalse(PushPreferenceCodec.decode(it).enabled)
        }
    }
}
