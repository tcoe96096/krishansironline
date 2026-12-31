package online.krishansir.shared.auth

import kotlinx.coroutines.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class StudentBrowserTest {
    private val host = object : StudentBrowserHost {
        override fun createMaterial(): BrowserPkceMaterial? = null
        override fun launchBrowser(address: String) = true
    }

    @Test fun staleAndForeignCallbacksCannotCompleteAnotherSignIn() = runTest {
        val root = GooglePkceFlow.CALLBACK
        val old = async(start = CoroutineStart.UNDISPATCHED) { StudentBrowserReturn.open(host, "first", "old") }
        assertNull(StudentBrowserReturn.open(host, "concurrent", "other"))
        old.cancelAndJoin()
        val fresh = async(start = CoroutineStart.UNDISPATCHED) { StudentBrowserReturn.open(host, "second", "new") }
        StudentBrowserReturn.receive("$root?ksol_nonce=old&code=stale")
        StudentBrowserReturn.receive("https://example.org/mobile-auth/callback?ksol_nonce=new&code=foreign")
        StudentBrowserReturn.receive("http://krishansir.online/mobile-auth/callback?ksol_nonce=new&code=insecure")
        StudentBrowserReturn.receive("$root?ksol_nonce=new&code=frag#access_token=bad")
        StudentBrowserReturn.receive("$root?ksol_nonce=new&code=dup&code=two")
        StudentBrowserReturn.receive("$root?ksol_nonce=new&code=extra&evil=1")
        StudentBrowserReturn.receive("$root?ksol_nonce=new&code=bad\nline")
        assertTrue(fresh.isActive)
        val valid = "$root?ksol_nonce=new&code=one"
        StudentBrowserReturn.receive(valid)
        StudentBrowserReturn.receive("$root?ksol_nonce=new&code=two")
        assertEquals(valid, fresh.await())
    }
}
