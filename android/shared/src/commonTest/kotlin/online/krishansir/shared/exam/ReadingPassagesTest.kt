package online.krishansir.shared.exam

import kotlin.test.*

class ReadingPassagesTest {
    @Test fun englishPassagePersistsAcrossQuestions() {
        val options=listOf("A","B")
        val first=ExamQuestion("1","Passage 1: Reading\n\nBooks provide knowledge.\n\nWhat do books provide?",options)
        val next=ExamQuestion("2","Based on Passage 1: What is the topic?",options)
        val expanded=ReadingPassages.expand(listOf(first,next),listOf("en","en"))
        assertEquals("What do books provide?",expanded[0].prompt)
        assertEquals("What is the topic?",expanded[1].prompt)
        assertEquals(expanded[0].passage,expanded[1].passage)
        assertEquals("Passage 1: Reading\n\nBooks provide knowledge.",expanded[1].passage)
        assertEquals(listOf("1","2"),expanded.map { it.id })
        assertEquals(options,expanded[1].options)
    }
    @Test fun missingOrConflictingPassagesRemainUnchanged() {
        val q=ExamQuestion("1","Based on Passage 9: Question?",listOf("A","B"))
        assertEquals(q,ReadingPassages.expand(listOf(q),listOf("en")).single())
        val a=q.copy(id="2",prompt="Passage 9: One\n\nText one.\n\nQuestion?")
        val b=q.copy(id="3",prompt="Passage 9: Two\n\nText two.\n\nQuestion?")
        assertEquals(listOf(a,b,q),ReadingPassages.expand(listOf(a,b,q),listOf("en","en","en")))
    }
    @Test fun hindiPassageReferencesAreIndependent() {
        val first=ExamQuestion("1","गद्यांश 1: अध्ययन\n\nपुस्तकें ज्ञान देती हैं।\n\nप्रश्न?",listOf("क","ख"))
        val next=ExamQuestion("2","गद्यांश 1 के आधार पर: विषय क्या है?",listOf("क","ख"))
        val expanded=ReadingPassages.expand(listOf(first,next),listOf("hi","hi"))
        assertEquals(first.prompt.substringBeforeLast("\n\n"),expanded[1].passage)
        assertEquals("विषय क्या है?",expanded[1].prompt)
    }
}
