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

    @Test fun rejectsRedirectFilename() = runTest {
        val client = CurrentAffairsClient(MockEngine {
            respond("""{"schemaVersion":1,"asOf":"2026-12-07","retentionStart":"2025-12-07","months":[{"month":"2026-12","file":"https://evil.example","count":1}]}""")
        })
        try { assertNull(client.index()) } finally { client.close() }
    }
}
