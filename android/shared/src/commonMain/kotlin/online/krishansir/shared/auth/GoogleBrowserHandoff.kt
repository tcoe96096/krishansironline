package online.krishansir.shared.auth

/** Optional platform boundary. Implement only after verified HTTPS callback association.
 * No raw callback is persisted, logged or accepted via a text input.
 */
internal interface GoogleBrowserHandoff {
    fun material(): BrowserPkceMaterial?
    suspend fun authorize(url: String): String?
}
internal class BrowserPkceMaterial(val verifier: String,val challenge: String,val nonce: String) {
    override fun toString() = "BrowserPkceMaterial(redacted)"
}

internal suspend fun TeacherSessionController.signInWithBrowser(browser: GoogleBrowserHandoff): Boolean {
    var accepted = false
    try {
        val material = browser.material() ?: return false
        val url = begin(material.verifier,material.challenge,material.nonce) ?: return false
        val callback = kotlinx.coroutines.withTimeoutOrNull(300000L) { browser.authorize(url) } ?: return false
        accepted = accept(callback)
        return accepted
    } finally {
        if(!accepted) kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) {
            // Only clear an abandoned pending authorization; retain a denial message.
            cancelPendingBrowser()
        }
    }
}
