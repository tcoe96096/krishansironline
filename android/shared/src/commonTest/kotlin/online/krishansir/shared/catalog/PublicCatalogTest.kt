package online.krishansir.shared.catalog

import io.ktor.client.engine.mock.*
import io.ktor.http.*
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.matchesLearningSearch
import online.krishansir.shared.auth.MobileAuthConfig
import kotlin.test.*

class PublicCatalogTest {
    private val config = MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture")
    private val id = "11111111-1111-4111-8111-111111111111"
    @Test fun learningSearchRequiresTokensAndMatchesThemAcrossPublishedFields() {
        assertFalse(matchesLearningSearch("   ", "English", "Class 10"))
        assertFalse(matchesLearningSearch("", "HTET"))
        assertTrue(matchesLearningSearch("  hTeT   2026 ", "HTET", "2026"))
        assertTrue(matchesLearningSearch("class 10", "Class", "10", "Social Science"))
        assertFalse(matchesLearningSearch("class 12", "Class", "10", "Social Science"))
    }

    @Test fun headlineLimitAppliesAfterDroppingIncompleteAndDuplicateRows() = runTest {
        val rows = (listOf(1) + (1..12)).joinToString(",") { n ->
            """{"id":"$n","title":{"hi":"खबर $n"},"date":"2026-12-13"}"""
        }
        val client = PublicCatalogClient(config, MockEngine { request ->
            assertNull(request.headers["Authorization"])
            assertNull(request.headers["apikey"])
            respond("""{"items":[{},$rows]}""")
        })
        try {
            val headlines = assertNotNull(client.homeHeadlines())
            assertEquals((1..10).map { it.toString() }, headlines.map { it.id })
            assertEquals("खबर 10", headlines.last().title)
        } finally { client.close() }
    }

    @Test fun studyRequiresPublishedReadyAndExplicitDownloadPermission() = runTest {
        val engine = MockEngine { request ->
            assertEquals(HttpMethod.Get, request.method)
            assertEquals("/rest/v1/ksol_presentations", request.url.encodedPath)
            assertEquals("eq.true", request.url.parameters["published"])
            assertEquals("eq.ready", request.url.parameters["status"])
            assertNull(request.headers[HttpHeaders.Authorization])
            respond("""[{"id":"$id","class_level":"10","subject":"English","chapter":"1","title":"Fixture","status":"ready","slide_count":3,"published":true,"source_format":"pdf"}]""")
        }
        val client = PublicCatalogClient(config, engine)
        try {
            val result = assertIs<CatalogResult.Loaded<StudyItem>>(client.study())
            assertFalse(result.items.single().downloadAllowed)
        } finally { client.close() }
    }
    @Test fun testCatalogNeverRequestsQuestionsOrAnswerKeys() = runTest {
        val client = PublicCatalogClient(config, MockEngine { request ->
            assertEquals("eq.true", request.url.parameters["is_published"])
            val select = checkNotNull(request.url.parameters["select"])
            assertFalse(select.contains("questions"))
            assertFalse(select.contains("answer"))
            respond("""[{"id":"$id","title":{"en":"Fixture","hi":"परीक्षा"},"class_level":"10","subject":"English","duration_minutes":30,"total_marks":40,"audience_type":"school","is_published":false}]""")
        })
        try { assertIs<CatalogResult.Unavailable>(client.tests()) } finally { client.close() }
    }
    @Test fun homepageNoticesUsePublishedVisibleScheduleAndExcludeDuplicateTests() = runTest {
        val client = PublicCatalogClient(config, MockEngine { request ->
            assertEquals("/rest/v1/site_notices", request.url.encodedPath)
            assertEquals("eq.true", request.url.parameters["is_published"])
            assertEquals("eq.true", request.url.parameters["show_on_homepage"])
            assertEquals("(or(starts_at.is.null,starts_at.lte.now),or(expires_at.is.null,expires_at.gt.now))", request.url.parameters["and"])
            assertEquals("not.ilike.test update", request.url.parameters["category"])
            assertNull(request.headers[HttpHeaders.Authorization])
            respond("""[{"id":"$id","title":{"en":"School notice","hi":"सूचना"},"details":"Details","category":"General","is_pinned":true,"is_published":true,"show_on_homepage":true,"link":"https://other.example/path"}]""")
        })
        try {
            val notice = assertIs<CatalogResult.Loaded<HomeNotice>>(client.homeNotices()).items.single()
            assertEquals("सूचना", notice.titleHi)
            assertTrue(notice.pinned)
            assertNull(notice.link)
        } finally { client.close() }
    }
    @Test fun selectedTestRequiresExactPublishedId() = runTest {
        val client = PublicCatalogClient(config, MockEngine { request ->
            assertEquals("eq.true", request.url.parameters["is_published"])
            assertEquals("eq.$id", request.url.parameters["id"])
            assertEquals("1", request.url.parameters["limit"])
            respond("""[{"id":"wrong-id","title":{"en":"Fixture","hi":"परीक्षा"},"class_level":"10","subject":"English","duration_minutes":30,"total_marks":40,"audience_type":"school","is_published":true}]""")
        })
        try { assertIs<CatalogResult.Unavailable>(client.publishedTest(id)) } finally { client.close() }
    }
    @Test fun latestTestFeedUsesPublishedMetadataAndBoundedPage() = runTest {
        val client = PublicCatalogClient(config, MockEngine { request ->
            assertEquals("eq.true", request.url.parameters["is_published"])
            assertEquals("updated_at.desc.nullslast,id.asc", request.url.parameters["order"])
            assertEquals("4", request.url.parameters["limit"])
            respond("[]")
        })
        try { assertTrue(assertIs<CatalogResult.Loaded<TestItem>>(client.tests(limit = 4)).items.isEmpty()) }
        finally { client.close() }
    }
    @Test fun competitiveTestAcceptsNullClassAndDecimalWholeMarks() = runTest {
        val client = PublicCatalogClient(config, MockEngine {
            respond("""[{"id":"htet-fixture","title":{"en":"HTET","hi":"एचटेट"},"class_level":null,"subject":"Teaching","duration_minutes":30,"total_marks":40.00,"audience_type":"competitive","target_exam":"HTET","is_published":true}]""")
        })
        try {
            val item = assertIs<CatalogResult.Loaded<TestItem>>(client.tests()).items.single()
            assertEquals("HTET", item.targetExam)
            assertEquals("", item.classLevel)
            assertEquals(40, item.totalMarks)
        } finally { client.close() }
    }

    @Test fun catalogRejectsOversizedResponseBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine {
            respond(" ".repeat(512001), HttpStatusCode.OK)
        })
        try { assertIs<CatalogResult.Unavailable>(client.tests()) } finally { client.close() }
    }

    @Test fun examNoticesRejectsOversizedResponseBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine {
            respond(" ".repeat(512001), HttpStatusCode.OK)
        })
        try { assertNull(client.examNotices("ctet")) } finally { client.close() }
    }

    @Test fun homepagePostersRejectsOversizedResponseBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine {
            respond(" ".repeat(2200001), HttpStatusCode.OK)
        })
        try { assertNull(client.homePosters()) } finally { client.close() }
    }
    @Test fun catalogRejectsOversizedMetadataBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine { respond(" ".repeat(512001)) })
        try { assertIs<CatalogResult.Unavailable>(client.tests()) } finally { client.close() }
    }

    @Test fun examNoticeFeedRejectsOversizedMetadataBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine { respond(" ".repeat(512001)) })
        try { assertNull(client.examNotices("htet")) } finally { client.close() }
    }

    @Test fun homepagePostersRejectOversizedConfigurationBeforeDecoding() = runTest {
        val client = PublicCatalogClient(config, MockEngine { respond(" ".repeat(2200001)) })
        try { assertNull(client.homePosters()) } finally { client.close() }
    }


    @Test fun invalidStudyClassNeverBroadensToUnfilteredCatalog() = runTest {
        var requests = 0
        val client = PublicCatalogClient(config, MockEngine { request ->
            requests++
            assertEquals("eq.10", request.url.parameters["class_level"])
            respond("""[{"id":"$id","class_level":"11","subject":"English","chapter":"1","title":"Fixture","status":"ready","slide_count":3,"published":true,"source_format":"pdf"}]""")
        })
        try {
            for (level in listOf("", "5", "13", " 10", "10,11")) {
                assertIs<CatalogResult.Unavailable>(client.study(classLevel = level))
            }
            assertEquals(0, requests)
            assertIs<CatalogResult.Unavailable>(client.study(classLevel = "10"))
            assertEquals(1, requests)
        } finally { client.close() }
    }

}
