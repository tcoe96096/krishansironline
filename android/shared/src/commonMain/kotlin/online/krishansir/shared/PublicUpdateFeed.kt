package online.krishansir.shared

import online.krishansir.shared.catalog.CatalogResult

/** Public catalogue only. No account or student token is opened by this job. */
object PublicUpdateFeed {
    suspend fun load(): Map<String,List<String>> {
        val client = createPublicHomeCatalog() ?: return emptyMap()
        return try {
            val result = mutableMapOf<String,List<String>>()
            val tests = client.tests(limit = 25)
            if (tests is CatalogResult.Loaded) result["tests"] = tests.items.map { it.id }
            val study = client.study(limit = 25)
            if (study is CatalogResult.Loaded) result["study"] = study.items.map { it.id }
            val notices = client.homeNotices()
            if (notices is CatalogResult.Loaded) result["notices"] = notices.items.map { it.id }
            result
        } finally { client.close() }
    }
}
