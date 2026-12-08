package online.krishansir.shared.auth

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

internal sealed interface TeacherSessionState {
    data object SignedOut : TeacherSessionState
    data object Waiting : TeacherSessionState
    data object Busy : TeacherSessionState
    data object Denied : TeacherSessionState
    data object Unavailable : TeacherSessionState
    class Approved(val profile: ApprovedTeacher) : TeacherSessionState
}

/** Serialized, memory-only teacher PKCE flow; only approved server profile is displayed.
 * Platform OAuth launcher and callback registration are separate release-gated work.
 */
internal class TeacherSessionController(
    private val flow: GooglePkceFlow,
    private val exchange: GoogleCodeExchangeClient,
    private val access: TeacherAccessClient
) {
    private val lock = Mutex()
    private var session: VerifiedGoogleSession? = null
    private val mutable = MutableStateFlow<TeacherSessionState>(TeacherSessionState.SignedOut)
    val state = mutable.asStateFlow()

    suspend fun begin(verifier: String, challenge: String, nonce: String): String? = lock.withLock {
        clear()
        try {
            val url = flow.begin(verifier,challenge,nonce,GoogleAccountTarget.Teacher)
            mutable.value = TeacherSessionState.Waiting
            url
        } catch(_: IllegalArgumentException) {
            mutable.value = TeacherSessionState.Denied
            null
        }
    }
    suspend fun accept(callback: String): Boolean = lock.withLock {
        if(mutable.value != TeacherSessionState.Waiting) return@withLock false
        val request = flow.accept(callback) ?: return@withLock false
        mutable.value = TeacherSessionState.Busy
        try {
            when(val result = exchange.exchange(request)) {
                is GoogleExchangeResult.Teacher -> {
                    session = result.session
                    mutable.value = TeacherSessionState.Approved(result.profile)
                    true
                }
                is GoogleExchangeResult.Student -> {
                    result.session.invalidate()
                    withContext(NonCancellable) { exchange.revoke(result.session.accessToken) }
                    mutable.value = TeacherSessionState.Denied
                    false
                }
                GoogleExchangeResult.Denied -> { mutable.value = TeacherSessionState.Denied; false }
                GoogleExchangeResult.Unavailable -> { mutable.value = TeacherSessionState.Unavailable; false }
            }
        } catch(e: CancellationException) {
            clear()
            throw e
        }
    }
    suspend fun cancelPendingBrowser() = lock.withLock {
        if(mutable.value == TeacherSessionState.Waiting || mutable.value == TeacherSessionState.Busy) {
            clear()
        }
    }
    suspend fun refresh(): Boolean = lock.withLock {
        val current = session ?: return@withLock false
        if(current.isExpired()) { clear(); return@withLock false }
        when(val result = access.verify(current.token, current.userId)) {
            is TeacherAccessResult.Approved -> {
                if(current.isExpired()) { clear(); false }
                else { mutable.value = TeacherSessionState.Approved(result.profile); true }
            }
            TeacherAccessResult.Denied -> { clear(); mutable.value = TeacherSessionState.Denied; false }
            TeacherAccessResult.Unavailable -> { clear(); mutable.value = TeacherSessionState.Unavailable; false }
        }
    }
    suspend fun workProgress(): TeacherWorkProgress? = lock.withLock {
        val current = session ?: return@withLock null
        if (current.isExpired()) { clear(); return@withLock null }
        val progress = access.workProgress(current)
        if (current.isExpired()) { clear(); null } else progress
    }
    suspend fun ownPhoto(): ByteArray? = lock.withLock {
        val current=session ?: return@withLock null
        if(current.isExpired()) { clear(); return@withLock null }
        access.ownPhoto(current)
    }
    suspend fun hasSession(): Boolean = lock.withLock {
        val current = session ?: return@withLock false
        if(current.isExpired()) { clear(); false } else true
    }
    suspend fun signOut(): Boolean = lock.withLock { clear() }
    private suspend fun clear(): Boolean {
        flow.cancel()
        val old = session
        session = null
        mutable.value = TeacherSessionState.SignedOut
        return old?.let { withContext(NonCancellable) { exchange.revoke(it.token) } } ?: true
    }
}
