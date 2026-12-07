package online.krishansir.app

import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom

/** Native PKCE material; memory only, never persisted or logged. */
internal class GooglePkceMaterial private constructor(val verifier: String, val challenge: String, val nonce: String) {
    override fun toString() = "GooglePkceMaterial(redacted)"
    companion object {
        private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        fun create(): GooglePkceMaterial {
            val random = SecureRandom()
            val verifier = encode(ByteArray(32).also { random.nextBytes(it) })
            val nonce = encode(ByteArray(32).also { random.nextBytes(it) })
            val challenge = encode(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))
            return GooglePkceMaterial(verifier, challenge, nonce)
        }
    }
}
