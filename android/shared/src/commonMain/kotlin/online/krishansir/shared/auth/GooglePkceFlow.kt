package online.krishansir.shared.auth

import io.ktor.http.*
import kotlin.time.TimeSource
import kotlinx.coroutines.flow.MutableStateFlow
import kotlin.time.Duration.Companion.minutes

internal enum class GoogleAccountTarget { Student, Teacher }

/** One pending flow per instance. Invoke from a single serialized UI scope.
 * Never log authorize URL, callback, verifier, nonce or exchange payload.
 * Native app/universal links and server redirect allowlist must be verified before use.
 */
internal class GooglePkceFlow(private val config: MobileAuthConfig) {
    companion object {
        const val CALLBACK = "https://krishansir.online/mobile-auth/callback"
        private val verifierPattern = Regex("^[A-Za-z0-9_-]{43}$")
        private val codePattern = Regex("^[A-Za-z0-9._~-]{1,512}$")
    }
    private class Pending(val verifier: String, val nonce: String, val target: GoogleAccountTarget,
        val deadline: kotlin.time.TimeMark)
    private var pending: Pending? = null
    internal class Exchange(val code: String, val verifier: String, val target: GoogleAccountTarget,
        private val deadline: kotlin.time.TimeMark) {
        private val claimed = MutableStateFlow(false)
        /** Even an internal retry must not send an already-consumed authorization code. */
        fun claim(): Boolean = !deadline.hasPassedNow() && claimed.compareAndSet(false, true)
        override fun toString() = "Exchange(redacted)"
    }

    /** Material must come from native cryptographically secure generators. */
    fun begin(verifier: String, challenge: String, nonce: String, target: GoogleAccountTarget): String {
        pending = null
        require(verifierPattern.matches(verifier) && verifierPattern.matches(challenge) && verifierPattern.matches(nonce))
        require(verifier != nonce && verifier != challenge && nonce != challenge)
        pending = Pending(verifier, nonce, target, TimeSource.Monotonic.markNow() + 5.minutes)
        val redirect = CALLBACK + "?ksol_nonce=" + nonce
        return config.projectUrl + "/auth/v1/authorize?provider=google&code_challenge_method=s256&code_challenge=" +
            challenge + "&redirect_to=" + redirect.encodeURLParameter()
    }

    fun cancel() { pending = null }

    /** Invalid callbacks do not consume an unrelated pending flow; successful ones are single-use. */
    fun accept(callback: String): Exchange? {
        val request = pending ?: return null
        if (request.deadline.hasPassedNow()) { cancel(); return null }
        if (callback.length > 2048 || !callback.startsWith(CALLBACK + "?") || '#' in callback ||
            callback.any { it.isWhitespace() || it.isISOControl() }) return null
        val url = runCatching { Url(callback) }.getOrNull() ?: return null
        val params = url.parameters
        if (params.names() != setOf("ksol_nonce", "code")) return null
        if (params.getAll("ksol_nonce")?.singleOrNull() != request.nonce) return null
        val code = params.getAll("code")?.singleOrNull()?.takeIf { codePattern.matches(it) } ?: return null
        cancel()
        return Exchange(code, request.verifier, request.target, request.deadline)
    }
}
