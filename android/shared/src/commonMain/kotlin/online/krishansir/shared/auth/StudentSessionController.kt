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
internal class StudentSessionController(private val auth: StudentAuthClient) {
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

    suspend fun signOut(): Boolean = lock.withLock { clearSession() }

    private suspend fun clearSession(): Boolean {
        val previous = session
        previous?.invalidate()
        session = null
        mutableState.value = StudentSessionState.SignedOut
        return previous?.let { withContext(NonCancellable) { auth.signOut(it) } } ?: true
    }
}
