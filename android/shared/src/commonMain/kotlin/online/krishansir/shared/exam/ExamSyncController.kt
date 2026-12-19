package online.krishansir.shared.exam

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

internal enum class DraftSync { Ready, Saving, Conflict, Unavailable, Finalizing, AwaitingServer, Confirmed }
internal data class ExamSyncState(val phase: DraftSync, val answers: Map<Int,Int>,val acknowledgedRevision: Long,
    val remainingSeconds: Long,val result: ServerExamResult?=null,val answersAcknowledged:Boolean=true)

/** A caller must supply the exact immutable server question snapshot for this attempt.
 * No start method here: published mutable test metadata is not an attempt snapshot.
 * Never automatically overwrite a revision conflict or resend an ambiguous manual finish.
 */
internal class ExamSyncController private constructor(private val api: ExamDraftClient,
    private val attempt: ExamAttemptRef, private val exam: ExamSession) {
    private val mutex=Mutex()
    private var saved=exam.answers()
    private val mutable=MutableStateFlow(ExamSyncState(DraftSync.Ready,saved,exam.revision,exam.remainingSeconds()))
    val state=mutable.asStateFlow()
    val questions: List<ExamQuestion> get() = exam.questions
    // Monotonic countdown: rendering must not wait behind a network save lock.
    fun countdownSeconds(): Long = exam.remainingSeconds()
    private fun publish(phase: DraftSync,result: ServerExamResult?=null) {
        val current=exam.answers()
        mutable.value=ExamSyncState(phase,current,exam.revision,exam.remainingSeconds(),result,current==saved)
    }
    suspend fun answer(questionIndex:Int,option:Int?): Boolean=mutex.withLock {
        if(mutable.value.phase!=DraftSync.Ready) return@withLock false
        if(!exam.moveTo(questionIndex) || !exam.choose(option)) return@withLock false
        publish(DraftSync.Ready)
        true
    }
    /** Call while the examination is visible; persists complete answer map, not deltas. */
    suspend fun autosave(): Boolean=mutex.withLock {
        if(mutable.value.phase!=DraftSync.Ready) return@withLock false
        saveLocked()
    }

    private suspend fun saveLocked(): Boolean {
        exam.tick()
        if(exam.phase!=ExamPhase.Answering) return false
        val snapshot=exam.answers()
        if(snapshot==saved) { publish(DraftSync.Ready); return true }
        val revision=exam.revision
        publish(DraftSync.Saving)
        return try {
            when(val result=api.save(attempt,exam.questions,snapshot,revision)) {
                is ExamRpcResult.Ok -> {
                    if(!exam.acknowledgeSave(revision,result.value)) { publish(DraftSync.Unavailable); false }
                    else { saved=snapshot;publish(DraftSync.Ready);true }
                }
                ExamRpcResult.Conflict -> { publish(DraftSync.Conflict);false }
                ExamRpcResult.Unavailable -> { publish(DraftSync.Unavailable);false }
            }
        } catch(e:CancellationException) { publish(DraftSync.Unavailable); throw e }
    }
    /** Explicit manual finish or deadline-only request; never sends post-deadline edits. */
    suspend fun finish(): Boolean=mutex.withLock {
        if(mutable.value.phase!=DraftSync.Ready) return@withLock false
        val submission=exam.beginSubmission() ?: return@withLock false
        publish(DraftSync.Finalizing)
        try {
            when(val result=api.finish(attempt,exam.questions,submission)) {
                is ExamRpcResult.Ok -> {
                    if(exam.confirm(result.value.attemptId,result.value.status)) { publish(DraftSync.Confirmed,result.value);true }
                    else { publish(DraftSync.AwaitingServer);false }
                }
                ExamRpcResult.Conflict -> { publish(DraftSync.AwaitingServer);false }
                ExamRpcResult.Unavailable -> { publish(DraftSync.AwaitingServer);false }
            }
        } catch(e:CancellationException) { publish(DraftSync.AwaitingServer); throw e }
    }
    /** Deadline ticks freeze editing; a separate server worker also finalizes closed/offline apps. */
    suspend fun tick(): Boolean {
        val expired=mutex.withLock {
            exam.tick()
            if(mutable.value.phase!=DraftSync.Confirmed) publish(mutable.value.phase)
            mutable.value.phase==DraftSync.Ready && exam.phase==ExamPhase.ExpiryPending
        }
        return if(expired) finish() else false
    }
    suspend fun reconcile(): Boolean = mutex.withLock { checkServer(false) }

    /** Explicit student action only. Never replay an ambiguous submission or conflict. */
    suspend fun retryUnsavedAnswers(): Boolean = mutex.withLock {
        if (mutable.value.phase != DraftSync.Unavailable || countdownSeconds() <= 0L) return@withLock false
        checkServer(true)
    }

    private suspend fun checkServer(allowRetry: Boolean): Boolean {
        if(mutable.value.phase==DraftSync.Confirmed) return true
        return when(val result=api.terminalStatus(attempt)) {
            is ExamRpcResult.Ok -> {
                val terminal=result.value
                if(terminal!=null) {
                    publish(DraftSync.Confirmed,terminal)
                    true
                } else recoverAcknowledgement(allowRetry)
            }
            else -> false
        }
    }
    // Called under the controller mutex after verifying the owned attempt is still active.
    // Only the exact next revision can acknowledge a save whose response was lost.
    private suspend fun recoverAcknowledgement(allowRetry: Boolean): Boolean {
        if (mutable.value.phase != DraftSync.Unavailable || countdownSeconds() <= 0L) return false
        val revision = exam.revision
        val answers = exam.answers()
        if (answers == saved || revision == Long.MAX_VALUE) return false
        val draft = (api.read(attempt, exam.questions) as? ExamRpcResult.Ok)?.value ?: return false
        if (draft.revision < revision) return false
        exam.constrainDeadline(draft.remaining)
        publish(DraftSync.Unavailable)
        if (countdownSeconds() <= 0L) return false
        // Retry only against the exact last confirmed snapshot, with the same expected revision.
        if (allowRetry && draft.revision == revision && draft.answers == saved) return saveLocked()
        if (draft.revision != revision + 1L || draft.answers != answers) return false
        if (!exam.acknowledgeSave(revision, draft.revision)) return false
        saved = answers
        publish(DraftSync.Ready)
        return true
    }
    /** Reload only a failed save. Never reopen a submitted or ambiguous finish. */
    suspend fun reloadSavedDraft(): ExamSyncController? = mutex.withLock {
        if (mutable.value.phase !in setOf(DraftSync.Unavailable, DraftSync.Conflict) ||
            countdownSeconds() <= 0L) return@withLock null
        val draft = (api.read(attempt, exam.questions) as? ExamRpcResult.Ok)?.value
            ?: return@withLock null
        if (draft.revision < exam.revision) return@withLock null
        exam.constrainDeadline(draft.remaining)
        publish(mutable.value.phase)
        if (countdownSeconds() <= 0L) return@withLock null
        val restored = fromDraft(api, attempt, exam.questions, draft) ?: return@withLock null
        restored.exam.inheritDeadline(exam)
        restored.takeIf { it.countdownSeconds() > 0L }
    }
    companion object {
        suspend fun startFromServer(api:ExamDraftClient,testId:String,language:String="en"):ExamSyncController? {
            val started=(api.startWithSnapshot(testId,language) as? ExamRpcResult.Ok)?.value ?: return null
            return fromDraft(api,started.attempt,started.snapshot.questions,started.snapshot.draft)
        }
        suspend fun resumeFromServer(api:ExamDraftClient,attempt:ExamAttemptRef,language:String="en"): ExamSyncController? {
            val snapshot=(api.snapshot(attempt,language) as? ExamRpcResult.Ok)?.value ?: return null
            return fromDraft(api,attempt,snapshot.questions,snapshot.draft)
        }
        suspend fun resume(api:ExamDraftClient,attempt:ExamAttemptRef,
            immutableServerQuestions:List<ExamQuestion>): ExamSyncController? {
            val draft=(api.read(attempt,immutableServerQuestions) as? ExamRpcResult.Ok)?.value ?: return null
            return fromDraft(api,attempt,immutableServerQuestions,draft)
        }
        private fun fromDraft(api:ExamDraftClient,attempt:ExamAttemptRef,immutableServerQuestions:List<ExamQuestion>,draft:ServerDraft):ExamSyncController? {
            val exam=try {
                ExamSession(attempt.id,immutableServerQuestions,draft.remaining,draft.answers,draft.revision)
            } catch(_:IllegalArgumentException) { return null }
            return ExamSyncController(api,attempt,exam)
        }
    }
}
