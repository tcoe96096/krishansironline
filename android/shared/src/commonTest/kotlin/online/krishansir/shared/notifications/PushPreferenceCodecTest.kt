package online.krishansir.shared.notifications

import kotlin.test.*

class PushPreferenceCodecTest {
    @Test fun roundTrip() {
        val value = PushPreferences(enabled=true,tests=false,results=false)
        assertEquals(value,PushPreferenceCodec.decode(PushPreferenceCodec.encode(value)))
    }
    @Test fun invalidDataFailsClosed() {
        listOf(null,"","2:111111","1:11111","1:1x1111").forEach {
            assertFalse(PushPreferenceCodec.decode(it).enabled)
        }
    }
}
