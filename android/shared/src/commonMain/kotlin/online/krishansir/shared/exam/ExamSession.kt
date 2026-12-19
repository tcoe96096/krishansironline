package online.krishansir.shared.exam

import kotlin.time.TimeSource
import kotlin.time.TimeMark
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds

internal data class ExamQuestion(val id: String, val prompt: String, val options: List<String>, val passage: String? = null)

internal enum class ExamPhase { Answering, ExpiryPending, Submitting, Confirmed }

/** UI state only. Server deadlines, revision and grading remain authoritative. */
internal class ExamSession(
    val attemptId: String,
    val questions: List<ExamQuestion>,
    remaining: Duration,
    initialAnswers: Map<Int, Int> = emptyMap(),
    initialRevision: Long = 0L,
    private val clock: TimeSource = TimeSource.Monotonic
) {
    private var deadline: TimeMark
    private val selections = initialAnswers.toMutableMap()
    var revision: Long = initialRevision
        private set
    var index = 0
        private set
    var phase = ExamPhase.Answering
        private set
    private var submissionSnapshot: Map<Int, Int>? = null
    init {
        require(questions.isNotEmpty() && questions.size <= 500)
        require(questions.map { it.id }.distinct().size == questions.size)
        require(questions.all { it.id.isNotBlank() && it.prompt.isNotBlank() && it.options.size in 2..8 })
        require(initialRevision >= 0 && initialAnswers.all { (q,a) -> q in questions.indices && a in questions[q].options.indices })
        require(remaining.isFinite() && remaining >= Duration.ZERO && remaining <= 86400.seconds)
        deadline = clock.markNow() + remaining
        tick()
    }
    /** A verified draft can shorten the running clock, never extend or restart it. */
    fun constrainDeadline(serverRemaining: Duration) {
        val now = clock.markNow()
        if (serverRemaining < -deadline.elapsedNow()) deadline = now + serverRemaining
        tick()
    }

    fun inheritDeadline(previous: ExamSession) {
        if (deadline.elapsedNow() <= previous.deadline.elapsedNow()) deadline = previous.deadline
        tick()
    }

    fun remainingSeconds(): Long {
        val left = -deadline.elapsedNow()
        return if (left <= Duration.ZERO) 0 else left.inWholeMilliseconds.let { (it + 999L) / 1000L }
    }
    fun tick() {
        if (phase == ExamPhase.Answering && deadline.hasPassedNow()) phase = ExamPhase.ExpiryPending
    }
    fun moveTo(next: Int): Boolean {
        tick()
        if (phase != ExamPhase.Answering || next !in questions.indices) return false
        index = next
        return true
    }
    fun choose(option: Int?): Boolean {
        tick()
        if (phase != ExamPhase.Answering || (option != null && option !in questions[index].options.indices)) return false
        if (option == null) selections.remove(index) else selections[index] = option
        return true
    }
    fun answers(): Map<Int, Int> = selections.toMap()
    fun acknowledgeSave(expectedRevision: Long, newRevision: Long): Boolean {
        tick()
        if (phase == ExamPhase.Confirmed || expectedRevision != revision || newRevision <= revision) return false
        revision = newRevision
        return true
    }
    /** Expiry must use server-side saved draft, never submit edited local answers after time. */
    fun beginSubmission(): Submission? {
        tick()
        return when(phase) {
            ExamPhase.Answering -> {
                val snapshot = selections.toMap()
                submissionSnapshot = snapshot
                phase = ExamPhase.Submitting
                Submission(snapshot, revision, false)
            }
            ExamPhase.ExpiryPending -> {
                phase = ExamPhase.Submitting
                Submission(emptyMap(), null, true)
            }
            else -> null
        }
    }
    /** Ambiguous network outcome stays locked; reconcile with server before any retry. */
    fun confirm(serverAttemptId: String, serverStatus: String): Boolean {
        if (phase != ExamPhase.Submitting || serverAttemptId != attemptId || serverStatus !in setOf("submitted","expired")) return false
        phase = ExamPhase.Confirmed
        submissionSnapshot = null
        return true
    }
    data class Submission(val answers: Map<Int,Int>, val expectedRevision: Long?, val expiryOnly: Boolean)
}
