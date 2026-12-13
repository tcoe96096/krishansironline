package online.krishansir.shared

import online.krishansir.shared.catalog.CatalogResult
import kotlinx.coroutines.*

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
            collectTopics(selection) { topic ->
                when (topic) {
                    "tests" -> (client.tests(limit = 25) as? CatalogResult.Loaded)?.items?.map { it.id }
                    "study" -> (client.study(limit = 25) as? CatalogResult.Loaded)?.items?.map { it.id }
                    "notices" -> (client.homeNotices() as? CatalogResult.Loaded)?.items?.map { it.id }
                    else -> null
                }
            }
        } finally { client.close() }
    }

    // A missing key means a failed check. An empty list is a successful first baseline.
    internal suspend fun collectTopics(
        selection: Set<String>,
        fetch: suspend (String) -> List<String>?
    ): Map<String, List<String>> {
        if (!valid(selection)) return emptyMap()
        return coroutineScope {
            selection.map { topic ->
                async {
                    try {
                        withTimeoutOrNull(15000L) { fetch(topic) }?.let { topic to it }
                    } catch (cancelled: CancellationException) {
                        currentCoroutineContext().ensureActive()
                        null
                    } catch (_: Exception) {
                        null
                    }
                }
            }.awaitAll().filterNotNull().toMap()
        }
    }
}
