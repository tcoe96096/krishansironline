package online.krishansir.shared.auth

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow

/** Host boundary for the system browser. Never persist the return URL. */
interface StudentBrowserHost {
    fun createMaterial(): BrowserPkceMaterial?
    fun launchBrowser(address: String): Boolean
}

object StudentBrowserReturn {
    // Enable only in a build with verified app links and the exact server redirect.
    internal const val verifiedLinksEnabled = false
    private class Request(val nonce: String, val answer: CompletableDeferred<String?>)
    private val pending = MutableStateFlow<Request?>(null)

    fun receive(address: String) {
        val request = pending.value ?: return
        if (address.length > 2048 || !address.startsWith(GooglePkceFlow.CALLBACK + "?")) return
        val params = runCatching { io.ktor.http.Url(address).parameters }.getOrNull() ?: return
        if (params.getAll("ksol_nonce")?.singleOrNull() != request.nonce) return
        // GooglePkceFlow.accept still validates the complete callback before exchange.
        if (pending.compareAndSet(request, null)) request.answer.complete(address)
    }

    internal suspend fun open(host: StudentBrowserHost, url: String, nonce: String): String? {
        val request = Request(nonce, CompletableDeferred())
        if (!pending.compareAndSet(null, request)) return null
        return try {
            if (host.launchBrowser(url)) request.answer.await() else null
        } finally {
            pending.compareAndSet(request, null)
            request.answer.cancel()
        }
    }
}

internal class StudentBrowser(private val host: StudentBrowserHost) : GoogleBrowserHandoff {
    private var nonce: String? = null
    override fun material() = host.createMaterial().also { nonce = it?.nonce }
    override suspend fun authorize(url: String): String? {
        val expected = nonce ?: return null
        nonce = null
        return StudentBrowserReturn.open(host, url, expected)
    }
}
