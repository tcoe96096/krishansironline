package online.krishansir.shared.auth

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

internal sealed interface StudentSessionState {
    data object SignedOut : StudentSessionState
    data object Busy : StudentSessionState
    data object InvalidInput : StudentSessionState
    data object Rejected : StudentSessionState
    data object Unavailable : StudentSessionState
    data object SignedIn : StudentSessionState
}

/** Memory-only session; call hasUnexpiredSession before protected navigation.
 * Server-side RLS is still mandatory. No credential persistence or production binding.
 */
internal class StudentSessionController(private val auth: StudentAuthClient,
    private val googleFlow: GooglePkceFlow? = null,
    private val googleExchange: GoogleCodeExchangeClient? = null) {
    private val lock = Mutex()
    private var session: VerifiedStudentSession? = null
    private val mutableState = MutableStateFlow<StudentSessionState>(StudentSessionState.SignedOut)
    val state = mutableState.asStateFlow()

    suspend fun signIn(identifier: String, password: String) = lock.withLock {
        clearSession()
        mutableState.value = StudentSessionState.Busy
        try {
            mutableState.value = when (val result = auth.signIn(identifier, password)) {
                StudentSignInResult.InvalidInput -> StudentSessionState.InvalidInput
                StudentSignInResult.Rejected -> StudentSessionState.Rejected
                StudentSignInResult.Unavailable -> StudentSessionState.Unavailable
                is StudentSignInResult.Verified -> {
                    session = result.session
                    StudentSessionState.SignedIn
                }
            }
        } catch (e: CancellationException) {
            clearSession()
            throw e
        }
    }

    /** Same approved student session for either sign-in method. */
    suspend fun signInWithBrowser(browser: GoogleBrowserHandoff): Boolean = lock.withLock {
        val flow = googleFlow ?: return@withLock false
        val exchange = googleExchange ?: return@withLock false
        clearSession()
        mutableState.value = StudentSessionState.Busy
        try {
            val material = browser.material()
            if(material == null) { mutableState.value = StudentSessionState.Unavailable; return@withLock false }
            val url = flow.begin(material.verifier,material.challenge,material.nonce,GoogleAccountTarget.Student)
            val callback = kotlinx.coroutines.withTimeoutOrNull(300000L) { browser.authorize(url) }
            val request = callback?.let { flow.accept(it) }
            if(request == null) { mutableState.value = StudentSessionState.Rejected; return@withLock false }
            when(val result = exchange.exchange(request)) {
                is GoogleExchangeResult.Student -> {
                    session = result.session
                    mutableState.value = StudentSessionState.SignedIn
                    true
                }
                is GoogleExchangeResult.Teacher -> {
                    withContext(NonCancellable) { exchange.revoke(result.session.token) }
                    mutableState.value = StudentSessionState.Rejected
                    false
                }
                GoogleExchangeResult.Denied -> { mutableState.value = StudentSessionState.Rejected; false }
                GoogleExchangeResult.Unavailable -> { mutableState.value = StudentSessionState.Unavailable; false }
            }
        } catch(e: CancellationException) {
            clearSession()
            throw e
        } catch(_: Exception) {
            mutableState.value = StudentSessionState.Unavailable
            false
        } finally { flow.cancel() }
    }

    suspend fun hasUnexpiredSession(): Boolean = lock.withLock {
        val current = session ?: return@withLock false
        if (current.isExpired()) {
            clearSession()
            false
        } else true
    }

    /** The returned handle is invalidated locally before server logout. */
    suspend fun verifiedSession(): VerifiedStudentSession? = lock.withLock {
        val current = session ?: return@withLock null
        if (current.isExpired()) { clearSession(); null } else current
    }

    /** Explicit server revalidation; failure removes local access before revocation. */
    suspend fun refresh(): Boolean = lock.withLock {
        val current = session ?: return@withLock false
        try {
            if (auth.revalidate(current)) true
            else { clearSession(); false }
        } catch (e: CancellationException) {
            clearSession()
            throw e
        }
    }

    suspend fun signOut(): Boolean = lock.withLock { clearSession() }

    private suspend fun clearSession(): Boolean {
        googleFlow?.cancel()
        val previous = session
        previous?.invalidate()
        session = null
        mutableState.value = StudentSessionState.SignedOut
        return previous?.let { withContext(NonCancellable) { auth.signOut(it) } } ?: true
    }
}
