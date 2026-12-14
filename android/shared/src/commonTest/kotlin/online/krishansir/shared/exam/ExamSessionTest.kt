package online.krishansir.shared.exam

import kotlin.test.*
import kotlin.time.TestTimeSource
import kotlin.time.Duration.Companion.seconds

class ExamSessionTest {
    private val questions = listOf(ExamQuestion("q1","Question one",listOf("A","B")),
        ExamQuestion("q2","Question two",listOf("A","B"),"Reading passage"))

    @Test fun resumeKeepsAnswersAndOriginalDeadline() {
        val clock = TestTimeSource()
        val exam = ExamSession("attempt",questions,10.seconds,mapOf(0 to 1),3,clock)
        assertEquals(mapOf(0 to 1),exam.answers())
        assertTrue(exam.moveTo(1))
        assertTrue(exam.choose(0))
        assertFalse(exam.choose(2))
        clock += 10.seconds
        assertFalse(exam.choose(1))
        assertEquals(0L,exam.remainingSeconds())
        val request = assertNotNull(exam.beginSubmission())
        assertTrue(request.expiryOnly)
        assertNull(request.expectedRevision)
        assertTrue(request.answers.isEmpty())
        assertNull(exam.beginSubmission())
        assertFalse(exam.confirm("different","expired"))
        assertTrue(exam.confirm("attempt","expired"))
    }

    @Test fun recoveredClockOnlyShortensAndCannotReviveExpiredAnswers() {
        val clock = TestTimeSource()
        val exam = ExamSession("attempt", questions, 90.seconds, clock = clock)
        clock += 20.seconds
        exam.constrainDeadline(120.seconds)
        assertEquals(70L, exam.remainingSeconds())
        exam.constrainDeadline(3.seconds)
        assertEquals(3L, exam.remainingSeconds())
        clock += 3.seconds
        exam.constrainDeadline(60.seconds)
        assertEquals(0L, exam.remainingSeconds())
        assertFalse(exam.choose(0))
        assertTrue(assertNotNull(exam.beginSubmission()).expiryOnly)
    }

    @Test fun manualSubmissionLocksAnswersUntilServerConfirmation() {
        val exam = ExamSession("attempt",questions,60.seconds)
        assertTrue(exam.choose(1))
        assertTrue(exam.acknowledgeSave(0,1))
        assertFalse(exam.acknowledgeSave(0,2))
        val request = assertNotNull(exam.beginSubmission())
        assertFalse(request.expiryOnly)
        assertEquals(mapOf(0 to 1),request.answers)
        assertEquals(1L,request.expectedRevision)
        assertFalse(exam.choose(null))
        assertNull(exam.beginSubmission())
        assertFalse(exam.confirm("attempt","in_progress"))
        assertTrue(exam.confirm("attempt","submitted"))
    }
}
