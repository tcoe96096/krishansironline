package online.krishansir.shared

import online.krishansir.shared.catalog.CatalogResult
import kotlinx.coroutines.*
import online.krishansir.shared.catalog.CurrentAffairsClient
import online.krishansir.shared.catalog.NewsIndex

internal sealed interface FeedCheck {
    data object Unavailable : FeedCheck
    data object Connected : FeedCheck
    data class Archive(val month: String, val count: Int) : FeedCheck
}

/** Public catalogue only. No account or student token is opened by this job. */
object PublicUpdateFeed {
    // Keep a single tap through cold startup. Only public topic names are accepted.
    internal val pendingTopic = kotlinx.coroutines.flow.MutableStateFlow<String?>(null)
    fun openTopic(topic: String) {
        if (topic in topics || topic == "updates") pendingTopic.value = topic
    }

    val defaultTopics: Set<String> = setOf("tests", "study", "notices")
    val topics: Set<String> = defaultTopics + "current_affairs"

    // asOf changes even on quiet days. Track the newest month's high-water count instead.
    internal fun newsMarker(index: NewsIndex): String? =
        index.months.maxByOrNull { it.month }?.let { it.month + ":" + it.count.toString().padStart(5, '0') }

    fun newsAdvanced(marker: String, previous: String): Boolean =
        previous.isNotEmpty() && marker > previous

    private suspend fun newsSnapshot(): List<String>? {
        val news = CurrentAffairsClient()
        return try { news.index()?.let { newsMarker(it) }?.let { listOf(it) } }
        finally { news.close() }
    }

    fun valid(selection: Set<String>) = selection.isNotEmpty() && topics.containsAll(selection)

    fun complete(selection: Set<String>, received: Set<String>) =
        valid(selection) && received == selection

    // Read-only diagnostics. Never consume unseen items or update scheduled job history.
    internal fun checkSummary(selection: Set<String>, feed: Map<String, List<String>>): Map<String, FeedCheck> {
        if (!valid(selection)) return emptyMap()
        return selection.associateWith { topic ->
            val items = feed[topic] ?: return@associateWith FeedCheck.Unavailable
            if (topic != "current_affairs") return@associateWith FeedCheck.Connected
            val marker = items.singleOrNull() ?: return@associateWith FeedCheck.Unavailable
            if (!Regex("[0-9]{4}-(0[1-9]|1[0-2]):[0-9]{5}").matches(marker)) {
                return@associateWith FeedCheck.Unavailable
            }
            val count = marker.substringAfter(':').toInt()
            if (count in 1..20000) FeedCheck.Archive(marker.substringBefore(':'), count)
            else FeedCheck.Unavailable
        }
    }

    // Do not let network exceptions escape the native background callback.
    suspend fun refreshPublic(selection: Set<String>): Map<String,List<String>> = try {
        kotlinx.coroutines.withTimeoutOrNull(18000L) { load(selection) } ?: emptyMap()
    } catch (cancelled: kotlinx.coroutines.CancellationException) {
        throw cancelled
    } catch (_: Exception) {
        emptyMap()
    }

    suspend fun load(selection: Set<String> = defaultTopics): Map<String,List<String>> {
        if (!valid(selection)) return emptyMap()
        val client = if (selection.any { it in defaultTopics }) createPublicHomeCatalog() else null
        return try {
            collectTopics(selection) { topic ->
                when (topic) {
                    "tests" -> (client?.tests(limit = 25) as? CatalogResult.Loaded)?.items?.map { it.id }
                    "study" -> (client?.study(limit = 25) as? CatalogResult.Loaded)?.items?.map { it.id }
                    "notices" -> (client?.homeNotices() as? CatalogResult.Loaded)?.items?.map { it.id }
                    "current_affairs" -> newsSnapshot()
                    else -> null
                }
            }
        } finally { client?.close() }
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
