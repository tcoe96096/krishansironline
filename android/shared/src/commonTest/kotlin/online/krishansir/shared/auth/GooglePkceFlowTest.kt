package online.krishansir.shared.auth

import io.ktor.http.Url
import kotlin.test.*

class GooglePkceFlowTest {
    private val verifier = "v".repeat(43)
    private val challenge = "c".repeat(43)
    private val nonce = "n".repeat(43)
    private fun flow() = GooglePkceFlow(MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"))

    @Test fun exactCallbackAndOneTimeCode() {
        val flow = flow()
        val start = Url(flow.begin(verifier, challenge, nonce, GoogleAccountTarget.Teacher))
        assertEquals("google", start.parameters["provider"])
        assertEquals("s256", start.parameters["code_challenge_method"])
        assertEquals(GooglePkceFlow.CALLBACK + "?ksol_nonce=" + nonce, start.parameters["redirect_to"])
        val url = GooglePkceFlow.CALLBACK + "?ksol_nonce=" + nonce + "&code=fixture-code"
        assertNull(flow.accept(url.replace("krishansir.online", "evil.example")))
        assertNull(flow.accept(url.replace(nonce, "wrong")))
        assertNull(flow.accept(url + "&code=second"))
        assertNull(flow.accept(url + "#access_token=unexpected"))
        assertNull(flow.accept(url + "&extra=unexpected"))
        assertNull(flow.accept(url + "\n"))
        val exchange = assertNotNull(flow.accept(url))
        assertEquals(GoogleAccountTarget.Teacher, exchange.target)
        assertEquals(verifier, exchange.verifier)
        assertTrue(exchange.claim())
        assertFalse(exchange.claim())
        assertNull(flow.accept(url))
    }

    @Test fun cancellingOrReplacingFlowInvalidatesOldCallback() {
        val flow = flow()
        flow.begin(verifier, challenge, nonce, GoogleAccountTarget.Student)
        flow.cancel()
        assertNull(flow.accept(GooglePkceFlow.CALLBACK + "?ksol_nonce=" + nonce + "&code=x"))
        flow.begin(verifier, challenge, nonce, GoogleAccountTarget.Student)
        flow.begin(verifier, challenge, "q".repeat(43), GoogleAccountTarget.Teacher)
        assertNull(flow.accept(GooglePkceFlow.CALLBACK + "?ksol_nonce=" + nonce + "&code=x"))
    }
}
