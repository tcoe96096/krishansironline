package online.krishansir.shared.auth

import kotlin.test.*

class StudentRefreshVaultTest {
    private class Vault : StudentRefreshVault {
        var raw: String? = ""
        var allowWrite = true
        var allowClear = true
        override fun readEncoded() = raw
        override fun writeEncoded(value: String): Boolean {
            if (!allowWrite) return false
            raw = value
            return true
        }
        override fun clearEncoded(): Boolean {
            if (!allowClear) return false
            raw = ""
            return true
        }
    }

    private val credential = StudentRefreshCredential("https://fixture.supabase.co",
        "11111111-1111-4111-8111-111111111111", "fixture-refresh")

    @Test fun roundtripAndClear() {
        val vault = Vault()
        val store = VaultStudentRefreshStore(vault)
        assertNull(store.read())
        store.write(credential)
        val restored = assertNotNull(store.read())
        assertEquals(credential.projectUrl, restored.projectUrl)
        assertEquals(credential.userId, restored.userId)
        assertEquals(credential.token, restored.token)
        assertFalse(assertNotNull(vault.raw).contains("access_token"))
        store.clear()
        assertNull(store.read())
    }

    @Test fun malformedAndUnavailableAreNotMissing() {
        val vault = Vault()
        val store = VaultStudentRefreshStore(vault)
        for (invalid in listOf(null, " ", "{}", "{\"version\":2}", "x".repeat(32769))) {
            vault.raw = invalid
            assertFails { store.read() }
        }
    }

    @Test fun storageFailuresPropagateToController() {
        val vault = Vault()
        val store = VaultStudentRefreshStore(vault)
        vault.allowWrite = false
        assertFails { store.write(credential) }
        vault.allowClear = false
        assertFails { store.clear() }
    }

    @Test fun invalidCredentialCannotBeWritten() {
        val vault = Vault()
        val store = VaultStudentRefreshStore(vault)
        assertFails { store.write(StudentRefreshCredential("http://fixture.supabase.co",
            credential.userId, credential.token)) }
        assertFails { store.write(StudentRefreshCredential(credential.projectUrl,
            credential.userId, "invalid token")) }
        assertEquals("", vault.raw)
    }
}
