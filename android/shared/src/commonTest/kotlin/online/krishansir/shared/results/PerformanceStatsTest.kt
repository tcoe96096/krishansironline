package online.krishansir.shared.results

import kotlin.test.*

class PerformanceStatsTest {
    @Test fun onlyVerifiedSubmittedScoresCount() {
        fun row(id:String,status:String,score:Double?,total:Double?) =
            ResultAttempt(id,id,status,"2026-12-12",score,total)
        val result=assertNotNull(verifiedStats(listOf(row("a","submitted",5.0,10.0),
            row("b","submitted",9.0,10.0),row("c","expired",10.0,10.0),
            row("d","submitted",null,10.0),row("e","submitted",12.0,10.0))))
        assertEquals(2,result.count)
        assertEquals(70.0,result.average,0.0001)
        assertEquals(90.0,result.best,0.0001)
    }
    @Test fun keepsDifferentAudiencesSeparate() {
        val row=ResultAttempt("a","a","submitted","2026-12-12",1.0,2.0,"Class 10",audience="school")
        assertNotEquals(row.categoryKey(),row.copy(audience="competitive").categoryKey())
        assertTrue(row.copy(audience=null).categoryKey().startsWith("unknown:"))
    }
}
