package online.krishansir.shared.catalog

import io.ktor.client.engine.mock.*
import kotlinx.coroutines.test.runTest
import kotlin.test.*

class CurrentAffairsClientTest {
    @Test fun readsExactMonthWithoutCredentials() = runTest {
        val client = CurrentAffairsClient(MockEngine { req ->
            assertEquals("krishansir.online", req.url.host)
            assertNull(req.headers["Authorization"])
            when(req.url.encodedPath) {
                "/mobile-data/current-affairs/index.json" -> respond("""{"schemaVersion":1,"asOf":"2026-12-07","retentionStart":"2025-12-07","months":[{"month":"2026-12","file":"2026-12.json","count":1}]}""")
                "/mobile-data/current-affairs/2026-12.json" -> respond("""{"schemaVersion":1,"month":"2026-12","items":[{"id":"fixture","date":"2026-12-07","category":"Economy","source":"Fixture","automatic":true,"languages":["en"],"title":{"en":"News"},"summary":{"en":"Summary"},"sourceLinks":{"en":"https://example.org/news"}}]}""")
                else -> error("Unexpected path")
            }
        })
        try {
            val index = assertNotNull(client.index())
            val article = assertIs<CatalogResult.Loaded<NewsArticle>>(client.month(index,"2026-12")).items.single()
            assertNull(article.titles["hi"])
            assertIs<CatalogResult.Unavailable>(client.month(index,"../../private"))
        } finally { client.close() }
    }

    @Test fun cachesPublicHeadlineIndexAndOneMonthUntilExplicitRefresh() = runTest {
        var headlineRequests = 0
        var indexRequests = 0
        var monthRequests = 0
        val client = CurrentAffairsClient(MockEngine { req ->
            assertNull(req.headers["Authorization"])
            assertNull(req.headers["apikey"])
            when (req.url.encodedPath) {
                "/current-affairs-highlights.json" -> {
                    headlineRequests++
                    respond("""{"items":[{"id":"h1","date":"2026-12-07","source":"Fixture","title":{"en":"Headline"}}]}""")
                }
                "/mobile-data/current-affairs/index.json" -> {
                    indexRequests++
                    respond("""{"schemaVersion":1,"asOf":"2026-12-07","retentionStart":"2025-12-07","months":[{"month":"2026-12","file":"2026-12.json","count":1}]}""")
                }
                "/mobile-data/current-affairs/2026-12.json" -> {
                    monthRequests++
                    respond("""{"schemaVersion":1,"month":"2026-12","items":[{"id":"fixture","date":"2026-12-07","category":"Economy","source":"Fixture","automatic":true,"languages":["en"],"title":{"en":"News"},"summary":{"en":"Summary"},"sourceLinks":{"en":"https://example.org/news"}}]}""")
                }
                else -> error("Unexpected path: ${req.url.encodedPath}")
            }
        })
        try {
            val index = assertNotNull(client.index())
            assertNotNull(client.index())
            assertEquals(1,indexRequests)
            assertIs<CatalogResult.Loaded<NewsArticle>>(client.month(index,"2026-12"))
            assertIs<CatalogResult.Loaded<NewsArticle>>(client.month(index,"2026-12"))
            assertEquals(1,monthRequests)
            assertEquals("h1",assertNotNull(client.headlines()).single().id)
            assertEquals("h1",assertNotNull(client.headlines()).single().id)
            assertEquals(1,headlineRequests)

            client.invalidateCache()
            val refreshedIndex = assertNotNull(client.index())
            assertIs<CatalogResult.Loaded<NewsArticle>>(client.month(refreshedIndex,"2026-12"))
            assertNotNull(client.headlines())
            assertEquals(2,indexRequests)
            assertEquals(2,monthRequests)
            assertEquals(2,headlineRequests)
        } finally { client.close() }
    }

    @Test fun dailyUsesLatestVerifiedEditionEvenAcrossYearBoundary() {
        val month = NewsMonth("2026-12", 2)
        val archive = NewsIndex("2027-01-01", "2026-01-01", listOf(month, NewsMonth("2026-11", 1)))
        val story = NewsArticle("a", "2026-12-31", "News", "Fixture", emptyMap(), emptyMap(), emptyMap(), false)
        val rows = listOf(story.copy(date="2026-12-29"), story, story.copy(date="2027-01-02"))
        assertEquals(listOf(month), availableNewsMonths(archive, "daily"))
        assertTrue(availableNewsMonths(archive, "monthly").isEmpty())
        assertEquals("2026-12-31", newsWindowStart(archive, "daily", rows))
        assertEquals("2027-01-01", newsWindowStart(archive, "daily", rows + story.copy(date=archive.asOf)))
        assertEquals("2026-12-26", newsWindowStart(archive, "weekly", rows))
    }

    @Test fun unavailableArchiveAllowsDatedPublicHeadlinesWithoutStudentHeaders() = runTest {
        val api = CurrentAffairsClient(MockEngine { request ->
            assertNull(request.headers["Authorization"])
            assertNull(request.headers["apikey"])
            when (request.url.encodedPath) {
                "/mobile-data/current-affairs/index.json" -> respond("<html>offline</html>")
                "/current-affairs-highlights.json" -> respond("""{"items":[
                    {"id":"x","date":"2026-02-29","title":{"en":"Invalid"}},
                    {"id":"a","date":"2026-12-12","title":{"en":"News","hi":"खबर"}},
                    {"id":"a","date":"2026-12-12","title":{"en":"Duplicate"}},
                    {"id":"b","date":"2026-12-11","title":{"en":"Original"}}
                ]}""")
                else -> error("Unexpected request")
            }
        })
        try {
            assertNull(api.index())
            val items = assertNotNull(api.headlines())
            assertEquals(listOf("a","b"), items.map { it.id })
            assertEquals("खबर", items.first().localizedTitle("hi"))
            assertEquals("News", items.first().localizedTitle("en"))
            assertEquals("Original", items.last().localizedTitle("hi"))
        } finally { api.close() }
    }

    @Test fun rejectsRedirectFilename() = runTest {
        val client = CurrentAffairsClient(MockEngine {
            respond("""{"schemaVersion":1,"asOf":"2026-12-07","retentionStart":"2025-12-07","months":[{"month":"2026-12","file":"https://evil.example","count":1}]}""")
        })
        try { assertNull(client.index()) } finally { client.close() }
    }
}
