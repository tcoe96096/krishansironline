package online.krishansir.shared

import online.krishansir.shared.catalog.CatalogResult

/** Public catalogue only. No account or student token is opened by this job. */
object PublicUpdateFeed {
    val topics: Set<String> = setOf("tests", "study", "notices")

    fun valid(selection: Set<String>) = selection.isNotEmpty() && topics.containsAll(selection)

    fun complete(selection: Set<String>, received: Set<String>) =
        valid(selection) && received == selection

    // Do not let network exceptions escape the native background callback.
    suspend fun refreshPublic(selection: Set<String>): Map<String,List<String>> = try {
        kotlinx.coroutines.withTimeoutOrNull(18000L) { load(selection) } ?: emptyMap()
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        emptyMap()
    }

    suspend fun load(selection: Set<String> = topics): Map<String,List<String>> {
        if (!valid(selection)) return emptyMap()
        val client = createPublicHomeCatalog() ?: return emptyMap()
        return try {
            val result = mutableMapOf<String,List<String>>()
            if ("tests" in selection) {
                val tests = client.tests(limit = 25)
                if (tests is CatalogResult.Loaded) result["tests"] = tests.items.map { it.id }
            }
            if ("study" in selection) {
                val study = client.study(limit = 25)
                if (study is CatalogResult.Loaded) result["study"] = study.items.map { it.id }
            }
            if ("notices" in selection) {
                val notices = client.homeNotices()
                if (notices is CatalogResult.Loaded) result["notices"] = notices.items.map { it.id }
            }
            result
        } finally { client.close() }
    }
}
