package online.krishansir.shared

import io.ktor.client.engine.mock.*
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.StudentRefreshVault
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class MobileRuntimeTest {
    @Test fun defaultRuntimeCreatesNoNewsClientOrRequests() {
        var engines = 0
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"), {
            engines++
            MockEngine { error("Unexpected network request") }
        })
        try {
            assertEquals(6,engines)
            assertNull(runtime.news)
            assertNotNull(runtime.students)
        } finally { runtime.close() }
    }

    @Test fun initializationWithoutVaultDoesNotCallNetwork() = runTest {
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            { MockEngine { error("Unexpected network request") } })
        try {
            runtime.initializeStudentSession()
            runtime.initializeStudentSession()
            assertFalse(runtime.students.hasUnexpiredSession())
        } finally { runtime.close() }
    }

    @Test fun configuredStartupReadsVaultOnlyOnce() = runTest {
        var reads = 0
        val vault = object : StudentRefreshVault {
            override fun readEncoded(): String { reads++; return "" }
            override fun writeEncoded(value: String): Boolean = error("Unexpected write")
            override fun clearEncoded(): Boolean = error("Unexpected clear")
        }
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            { MockEngine { error("Unexpected network request") } }, studentVault = vault)
        try {
            runtime.initializeStudentSession()
            runtime.initializeStudentSession()
            assertEquals(1, reads)
            assertFalse(runtime.students.hasUnexpiredSession())
        } finally { runtime.close() }
    }

    @Test fun concurrentConfiguredStartupReadsVaultOnlyOnce() = runTest {
        var reads = 0
        val vault = object : StudentRefreshVault {
            override fun readEncoded(): String { reads++; return "" }
            override fun writeEncoded(value: String): Boolean = error("Unexpected write")
            override fun clearEncoded(): Boolean = error("Unexpected clear")
        }
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            { MockEngine { error("Unexpected network request") } }, studentVault = vault)
        try {
            List(8) { async { runtime.initializeStudentSession() } }.awaitAll()
            assertEquals(1, reads)
            assertFalse(runtime.students.hasUnexpiredSession())
        } finally { runtime.close() }
    }

    @Test fun unavailableVaultFailsClosedAndExplicitRetryCanRecover() = runTest {
        var reads = 0
        val vault = object : StudentRefreshVault {
            override fun readEncoded(): String? {
                reads++
                return if (reads == 1) null else ""
            }
            override fun writeEncoded(value: String): Boolean = error("Unexpected write")
            override fun clearEncoded(): Boolean = error("Unexpected clear")
        }
        val runtime = MobileRuntime(MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture"),
            { MockEngine { error("Unexpected network request") } }, studentVault = vault)
        try {
            runtime.initializeStudentSession()
            assertEquals(1, reads)
            assertEquals(online.krishansir.shared.auth.StudentSessionState.Unavailable, runtime.students.state.value)
            assertNull(runtime.students.verifiedSession())

            // The login screen's explicit retry must be able to recover after device unlock.
            assertFalse(runtime.students.restoreStoredSession())
            assertEquals(2, reads)
            assertEquals(online.krishansir.shared.auth.StudentSessionState.SignedOut, runtime.students.state.value)
            assertNull(runtime.students.verifiedSession())
        } finally { runtime.close() }
    }
}
