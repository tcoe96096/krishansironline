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


    @Test fun malformedSlideLengthsNeverEnterCacheOrReachOriginalStorage() = runTest {
        val id = "11111111-1111-4111-8111-111111111111"
        val version = "2026-12-21T00:00:00Z"
        val metadata = """[{"id":"$id","published":true,"status":"ready","slide_count":1,"allow_download":false,"updated_at":"$version","source_format":"pdf"}]"""
        var lengths = listOf("1")
        var metadataReads = 0
        var slideReads = 0
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/rest/v1/ksol_presentations" -> {
                    metadataReads++
                    respond(metadata, status = HttpStatusCode.OK)
                }
                "/storage/v1/object/ksol-ppt-slides/$id/slide-1.png" -> {
                    slideReads++
                    respond("not a PNG", status = HttpStatusCode.OK,
                        headers = io.ktor.http.headersOf("Content-Length" to lengths))
                }
                else -> error("Unexpected storage request: ${request.url.encodedPath}")
            }
        }
        val client = StudyPageClient(
            MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"), engine
        )
        val item = StudyItem(
            id = id, classLevel = "10", subject = "Social Science", title = "Fixture",
            chapter = "Resources", slideCount = 1, format = "pdf",
            downloadAllowed = false, updatedAt = version
        )
        try {
            for (invalid in listOf(listOf("1"), listOf("-1"), listOf("invalid"),
                listOf("8000001"), listOf("9", "9"), listOf("9"), emptyList())) {
                lengths = invalid
                assertNull(client.page(item, 1))
                assertEquals(0, client.cacheUsage.value.pages)
                assertEquals(0, client.cacheUsage.value.bytes)
            }
            assertNull(client.original(item))
            assertEquals(7, slideReads)
            assertEquals(8, metadataReads)
        } finally {
            client.close()
        }
    }


    @Test fun unpublishedDuringSlideFetchIsNeverReturnedOrCached() = runTest {
        val id = "11111111-1111-4111-8111-111111111111"
        val version = "2026-12-21T00:00:00Z"
        fun metadata(published: Boolean) = """[{"id":"$id","published":$published,"status":"ready","slide_count":1,"allow_download":false,"updated_at":"$version","source_format":"pdf"}]"""
        val png = ByteArray(33)
        byteArrayOf(-119,80,78,71,13,10,26,10).copyInto(png)
        png[11] = 13
        "IHDR".encodeToByteArray().copyInto(png, 12)
        png[19] = 1
        png[23] = 1
        var metadataReads = 0
        var slideReads = 0
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/rest/v1/ksol_presentations" -> {
                    metadataReads++
                    respond(metadata(metadataReads == 1), status = HttpStatusCode.OK)
                }
                "/storage/v1/object/ksol-ppt-slides/$id/slide-1.png" -> {
                    slideReads++
                    respond(png.copyOf(), status = HttpStatusCode.OK)
                }
                else -> error("Unexpected request")
            }
        }
        val client = StudyPageClient(MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"), engine)
        val item = StudyItem(id = id, classLevel = "10", subject = "Social Science",
            title = "Fixture", chapter = "Resources", slideCount = 1, format = "pdf",
            downloadAllowed = false, updatedAt = version)
        try {
            assertNull(client.page(item, 1))
            assertEquals(2, metadataReads)
            assertEquals(1, slideReads)
            assertEquals(0, client.cacheUsage.value.pages)
            assertEquals(0, client.cacheUsage.value.bytes)
        } finally { client.close() }
    }


    @Test fun cachedSlideIsInvalidatedWhenPublicationIsRevoked() = runTest {
        val id = "11111111-1111-4111-8111-111111111111"
        val version = "2026-12-21T00:00:00Z"
        var published = true
        var metadataReads = 0
        var slideReads = 0
        val png = ByteArray(33).also {
            byteArrayOf(-119,80,78,71,13,10,26,10).copyInto(it)
            it[11] = 13
            "IHDR".encodeToByteArray().copyInto(it, 12)
            it[19] = 1
            it[23] = 1
        }
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/rest/v1/ksol_presentations" -> {
                    metadataReads++
                    respond("""[{"id":"$id","published":$published,"status":"ready","slide_count":1,"allow_download":false,"updated_at":"$version","source_format":"pdf"}]""", status = HttpStatusCode.OK)
                }
                "/storage/v1/object/ksol-ppt-slides/$id/slide-1.png" -> {
                    slideReads++
                    respond(png.copyOf(), status = HttpStatusCode.OK)
                }
                else -> error("Unexpected request")
            }
        }
        val client = StudyPageClient(MobileAuthConfig("https://fixture.supabase.co", "sb_publishable_fixture"), engine)
        val item = StudyItem(id = id, classLevel = "10", subject = "Social Science",
            title = "Fixture", chapter = "Resources", slideCount = 1, format = "pdf",
            downloadAllowed = false, updatedAt = version)
        try {
            val first = client.page(item, 1)
            assertEquals(png.toList(), first?.toList())
            assertEquals(1, client.cacheUsage.value.pages)
            assertEquals(33, client.cacheUsage.value.bytes)
            first?.fill(0)
            val second = client.page(item, 1)
            assertEquals(png.toList(), second?.toList())
            assertEquals(1, slideReads)
            assertEquals(3, metadataReads)
            published = false
            assertNull(client.page(item, 1))
            assertEquals(0, client.cacheUsage.value.pages)
            assertEquals(0, client.cacheUsage.value.bytes)
            assertEquals(1, slideReads)
            assertEquals(4, metadataReads)
            assertNull(client.page(item, 1))
            assertEquals(1, slideReads)
        } finally { client.close() }
    }

}
