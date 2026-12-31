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
    data object RateLimited : StudentSessionState
    data object Unavailable : StudentSessionState
    data object SignedIn : StudentSessionState
}

/** Optional platform-backed store for opaque refresh material only.
 * Implementations must atomically replace the credential and throw on any storage failure.
 * No access token, password, or locally calculated expiry may be persisted.
 */
internal interface StudentRefreshStore {
    fun read(): StudentRefreshCredential?
    fun write(credential: StudentRefreshCredential)
    fun clear()
}

/** Server-verified session; optional secure persistence is explicitly injected.
 * Server-side RLS remains mandatory. Default controller remains memory-only.
 */
internal class StudentSessionController(private val auth: StudentAuthClient,
    private val googleFlow: GooglePkceFlow? = null,
    private val googleExchange: GoogleCodeExchangeClient? = null,
    private val refreshStore: StudentRefreshStore? = null) {
    private val lock = Mutex()
    private var session: VerifiedStudentSession? = null
    // Invalidated handle retained only for explicit cleanup; never returned to protected clients.
    private var paused: VerifiedStudentSession? = null
    private var storageCleared = true
    private val mutableState = MutableStateFlow<StudentSessionState>(StudentSessionState.SignedOut)
    val state = mutableState.asStateFlow()

    suspend fun signIn(identifier: String, password: String) = lock.withLock {
        clearSession()
        if (!storageCleared) {
            mutableState.value = StudentSessionState.Unavailable
            return@withLock
        }
        mutableState.value = StudentSessionState.Busy
        try {
            mutableState.value = when (val result = auth.signIn(identifier, password)) {
                StudentSignInResult.InvalidInput -> StudentSessionState.InvalidInput
                StudentSignInResult.Rejected -> StudentSessionState.Rejected
                StudentSignInResult.RateLimited -> StudentSessionState.RateLimited
                StudentSignInResult.Unavailable -> StudentSessionState.Unavailable
                is StudentSignInResult.Verified -> publish(result.session)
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
        if (!storageCleared) {
            mutableState.value = StudentSessionState.Unavailable
            return@withLock false
        }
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
                    mutableState.value = publish(result.session)
                    mutableState.value == StudentSessionState.SignedIn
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

    /** Restore only after a fresh server exchange and atomic replacement of rotated material. */
    suspend fun restoreStoredSession(): Boolean = lock.withLock {
        val store = refreshStore ?: return@withLock false
        if (session != null || !storageCleared) return@withLock false
        mutableState.value = StudentSessionState.Busy
        // A locked/unavailable device vault must not be destroyed merely because reading failed.
        // No server exchange has occurred; allow an explicit retry without granting access.
        val credential = try { store.read() }
        catch (e: CancellationException) {
            mutableState.value = StudentSessionState.SignedOut
            throw e
        } catch (_: Exception) {
            mutableState.value = StudentSessionState.Unavailable
            return@withLock false
        }
        try {
            if (credential == null) {
                mutableState.value = StudentSessionState.SignedOut
                return@withLock false
            }
            val result = auth.restore(credential)
            mutableState.value = when (result) {
                is StudentSignInResult.Verified -> publish(result.session)
                StudentSignInResult.RateLimited -> StudentSessionState.RateLimited
                StudentSignInResult.Unavailable -> {
                    // A temporary outage must not erase the saved login. No protected
                    // access is granted until a new server exchange succeeds.
                    StudentSessionState.Unavailable
                }
                else -> {
                    clearSession()
                    if (result == StudentSignInResult.Rejected && storageCleared)
                        StudentSessionState.Rejected else StudentSessionState.Unavailable
                }
            }
            mutableState.value == StudentSessionState.SignedIn
        } catch (e: CancellationException) {
            clearSession()
            throw e
        } catch (_: Exception) {
            clearSession()
            mutableState.value = StudentSessionState.Unavailable
            false
        }
    }

    suspend fun accountSummary(): StudentAuthClient.AccountSummary? = lock.withLock {
        val current = session ?: return@withLock null
        if (current.isExpired()) { clearSession(); return@withLock null }
        auth.accountSummary(current)
    }

    suspend fun changePassword(currentPassword: String, newPassword: String): ChangePasswordResult = lock.withLock {
        val current = session ?: return@withLock ChangePasswordResult.SessionExpired
        if (current.isExpired()) { clearSession(); return@withLock ChangePasswordResult.SessionExpired }
        val result = auth.changePassword(current, currentPassword, newPassword)
        if (result == ChangePasswordResult.SessionExpired) clearSession()
        result
    }

    private suspend fun publish(verified: VerifiedStudentSession): StudentSessionState {
        // Keep the verified handle private until the optional storage update succeeds.
        session = verified
        paused = null
        try {
            refreshStore?.let { store ->
                val credential = verified.refreshCredential
                if (credential == null) store.clear() else store.write(credential)
            }
        } catch (e: CancellationException) {
            clearSession()
            throw e
        } catch (_: Exception) {
            clearSession()
            return StudentSessionState.Unavailable
        }
        if (verified.isExpired()) {
            clearSession()
            return StudentSessionState.Rejected
        }
        return StudentSessionState.SignedIn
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
        revalidateLocked(current)
    }

    /** A delayed periodic check cannot revalidate or revoke a replacement account. */
    suspend fun refreshIfCurrent(expected: VerifiedStudentSession): Boolean = lock.withLock {
        val current = session ?: return@withLock false
        if (current !== expected) return@withLock false
        revalidateLocked(current)
    }

    private suspend fun revalidateLocked(current: VerifiedStudentSession): Boolean {
        return try {
            val stored = current.refreshCredential
            val vault = refreshStore
            val status = if (vault != null && stored != null && current.renewalDue()) {
                when (val rotated = auth.restore(stored)) {
                    is StudentSignInResult.Verified -> {
                        val next = rotated.session
                        try {
                            check(next.userId == current.userId && !next.isExpired())
                            vault.write(requireNotNull(next.refreshCredential))
                            current.adoptVerifiedTokens(next)
                        } catch (failure: Exception) {
                            withContext(NonCancellable) { auth.signOut(next) }
                            throw failure
                        } finally { next.invalidate() }
                        StudentRevalidation.Verified
                    }
                    StudentSignInResult.RateLimited, StudentSignInResult.Unavailable -> StudentRevalidation.Unavailable
                    else -> StudentRevalidation.Denied
                }
            } else auth.revalidateStatus(current)
            when(status) {
                StudentRevalidation.Verified -> if(!current.isExpired()) true else { clearSession();false }
                StudentRevalidation.Denied -> { clearSession();false }
                StudentRevalidation.Unavailable -> {
                    if(refreshStore!=null && current.refreshCredential!=null && !current.isExpired()) {
                        // Fail closed immediately. Preserve the existing vault credential only for
                        // an explicit fresh server exchange after connectivity recovers.
                        current.invalidate()
                        paused=current
                        session=null
                        mutableState.value=StudentSessionState.Unavailable
                    } else clearSession()
                    false
                }
            }
        } catch (e: CancellationException) {
            clearSession()
            throw e
        } catch (_: Exception) {
            clearSession()
            false
        }
    }

    suspend fun signOut(): Boolean = lock.withLock { clearSession() }

    private suspend fun clearSession(): Boolean {
        googleFlow?.cancel()
        val previous = session ?: paused
        previous?.invalidate()
        session = null
        paused = null
        mutableState.value = StudentSessionState.SignedOut
        storageCleared = try {
            refreshStore?.clear()
            true
        } catch (_: Exception) { false }
        val revoked = previous?.let { withContext(NonCancellable) { auth.signOut(it) } } ?: true
        return storageCleared && revoked
    }
}
