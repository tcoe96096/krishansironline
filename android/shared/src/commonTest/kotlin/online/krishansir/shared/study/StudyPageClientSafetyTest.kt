package online.krishansir.shared.study

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.catalog.StudyItem
import kotlin.test.Test
import kotlin.test.assertNull
import kotlin.test.assertEquals

class StudyPageClientSafetyTest {
    @Test fun oversizedPublicationMetadataIsRejectedBeforeParsingOrStorageRead() = runTest {
        var requests = 0
        val engine = MockEngine { request ->
            requests++
            check(request.url.encodedPath == "/rest/v1/ksol_presentations")
            respond(" ".repeat(65_537), status = HttpStatusCode.OK)
        }
        val client = StudyPageClient(
            MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"),
            engine
        )
        try {
            val item = StudyItem(
                id = "11111111-1111-4111-8111-111111111111",
                classLevel = "10",
                subject = "Social Science",
                title = "Fixture",
                chapter = "Resources",
                slideCount = 1,
                format = "pdf",
                downloadAllowed = false,
                updatedAt = "2026-12-21T00:00:00Z"
            )
            assertNull(client.page(item, 1))
            assertNull(client.downloadAllowed(item).takeIf { it })
            // Both calls are metadata-only; neither may reach Storage after the oversized response.
            assertEquals(2, requests)
        } finally {
            client.close()
        }
    }
    @Test fun inconsistentMetadataLengthsNeverAuthorizeStorageRead() = runTest {
        var lengths = listOf("1")
        var requests = 0
        val engine = MockEngine { request ->
            requests++
            check(request.url.encodedPath == "/rest/v1/ksol_presentations")
            respond("[]", status = HttpStatusCode.OK,
                headers = io.ktor.http.headersOf("Content-Length" to lengths))
        }
        val client = StudyPageClient(
            MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"), engine
        )
        val item = StudyItem(
            id = "11111111-1111-4111-8111-111111111111",
            classLevel = "10", subject = "Social Science", title = "Fixture",
            chapter = "Resources", slideCount = 1, format = "pdf",
            downloadAllowed = false, updatedAt = "2026-12-21T00:00:00Z"
        )
        try {
            for (invalid in listOf(listOf("1"), listOf("-1"), listOf("invalid"),
                listOf("65537"), listOf("2", "2"))) {
                lengths = invalid
                assertNull(client.page(item, 1))
            }
            lengths = listOf("2")
            assertNull(client.page(item, 1))
            assertEquals(6, requests)
        } finally {
            client.close()
        }
    }

}
