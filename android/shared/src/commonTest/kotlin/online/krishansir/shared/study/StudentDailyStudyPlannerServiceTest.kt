package online.krishansir.shared.study

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.auth.VerifiedStudentSession
import kotlin.time.TimeSource
import kotlin.time.Duration.Companion.seconds
import kotlin.test.*

class StudentDailyStudyPlannerServiceTest {
    private val owner="11111111-1111-4111-8111-111111111111"
    private val revision="44444444-4444-4444-8444-444444444444"
    private val config=MobileAuthConfig("https://fixture.supabase.co","sb_publishable_fixture")
    private fun session()=VerifiedStudentSession(owner,"fixture",TimeSource.Monotonic.markNow()+3600.seconds)

    @Test fun kolkataDateChangesAtHalfPastUtc() {
        assertEquals("2026-12-18",kolkataDateFromEpochSeconds(1797618599L))
        assertEquals("2026-12-19",kolkataDateFromEpochSeconds(1797618600L))
    }

    @Test fun readsOnlyOwnPlansThroughAuthenticatedApi()=runTest {
        val api=StudentDailyStudyPlannerService(config,session(),MockEngine { request ->
            assertEquals(HttpMethod.Get,request.method)
            assertEquals("/rest/v1/student_daily_study_plans",request.url.encodedPath)
            assertEquals("eq."+owner,request.url.parameters["student_id"])
            assertEquals("lte.2026-12-19",request.url.parameters["study_date"])
            assertEquals("Bearer fixture",request.headers[HttpHeaders.Authorization])
            respond("""[
              {"student_id":"$owner","study_date":"2026-12-19","goal_minutes":60,"completed_minutes":30,"completed_tasks":["material"],"revision":"$revision"},
              {"student_id":"$owner","study_date":"2026-12-18","goal_minutes":45,"completed_minutes":45,"completed_tasks":["test"],"revision":"$revision"}
            ]""")
        },nowEpochSeconds={1797618600L})
        try {
            val loaded=assertNotNull(api.load())
            assertEquals(60,loaded.today?.goalMinutes)
            assertEquals(2,loaded.recentDays.size)
        } finally { api.close() }
    }

    @Test fun insertSavesValidatedOwnPlan()=runTest {
        var observedMethod:HttpMethod?=null
        var observedPath:String?=null
        var observedPrefer:String?=null
        val api=StudentDailyStudyPlannerService(config,session(),MockEngine { request ->
            observedMethod=request.method
            observedPath=request.url.encodedPath
            observedPrefer=request.headers[HttpHeaders.Prefer]
            respond("""[{"student_id":"$owner","study_date":"2026-12-19","goal_minutes":90,"completed_minutes":30,"completed_tasks":["material","review"],"revision":"$revision"}]""",HttpStatusCode.Created)
        },nowEpochSeconds={1797618600L},revisionFactory={revision})
        try {
            val result=api.save(null,90,30,setOf("material","review"))
            assertEquals(HttpMethod.Post,observedMethod,"Planner must insert a new row with POST")
            assertEquals("/rest/v1/student_daily_study_plans",observedPath,"Planner endpoint")
            assertEquals("return=representation",observedPrefer,"Save must request the returned row")
            val saved=assertIs<DailyStudyPlanSave.Saved>(result)
            assertEquals(90,saved.plan.goalMinutes)
            assertEquals(setOf("material","review"),saved.plan.completedTasks)
        } finally { api.close() }
    }

    @Test fun updateUsesRevisionAndTreatsEmptyResponseAsConflict()=runTest {
        val current=DailyStudyPlan("2026-12-19",60,15,setOf("material"),revision)
        val api=StudentDailyStudyPlannerService(config,session(),MockEngine { request ->
            assertEquals(HttpMethod.Patch,request.method)
            assertEquals("eq."+revision,request.url.parameters["revision"])
            respond("[]")
        },nowEpochSeconds={1797618600L})
        try { assertEquals(DailyStudyPlanSave.Conflict,api.save(current,60,30,setOf("material"))) }
        finally { api.close() }
    }

    @Test fun invalidPlanValuesAreRejectedBeforeNetwork()=runTest {
        val api=StudentDailyStudyPlannerService(config,session(),MockEngine { error("No request allowed") },
            nowEpochSeconds={1797618600L})
        try {
            assertEquals(DailyStudyPlanSave.Unavailable,api.save(null,61,0,emptySet()))
            assertEquals(DailyStudyPlanSave.Unavailable,api.save(null,60,1441,emptySet()))
            assertEquals(DailyStudyPlanSave.Unavailable,api.save(null,60,0,setOf("material","other")))
        } finally { api.close() }
    }
}
