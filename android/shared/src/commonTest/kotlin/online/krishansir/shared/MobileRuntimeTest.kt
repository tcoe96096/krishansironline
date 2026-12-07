package online.krishansir.shared

import io.ktor.client.engine.mock.*
import online.krishansir.shared.auth.MobileAuthConfig
import kotlin.test.*

class MobileRuntimeTest {
    @Test fun defaultRuntimeCreatesNoNewsClientOrRequests() {
        var engines = 0
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"), {
            engines++
            MockEngine { error("Unexpected network request") }
        })
        try {
            assertEquals(3,engines)
            assertNull(runtime.news)
            assertNotNull(runtime.students)
        } finally { runtime.close() }
    }
}
