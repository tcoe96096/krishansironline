package online.krishansir.shared.notifications

/** Memory-only baseline; never announces historical notices on first fetch or account change. */
internal class InAppNoticeTracker {
    private var owner:String?=null
    private var seen:Set<String>?=null
    fun reset(){owner=null;seen=null}
    fun observe(account:String,unread:Map<String,String>,prefs:PushPreferences):Int {
        val previous=seen.takeIf{owner==account}
        owner=account
        // Remember previously observed IDs within this signed-in session, including read notices.
        // Bound memory; after saturation silently re-baseline rather than repeat alerts.
        val all=previous.orEmpty()+unread.keys
        seen=if(all.size>2000)unread.keys.toSet() else all
        if(previous==null||all.size>2000)return 0
        return unread.count{(id,category)->id !in previous&&prefs.allows(category)}
    }
}

/** Keep only attempt IDs in memory. Zero is a valid score. */
internal fun readyResults(rows: List<online.krishansir.shared.results.ResultAttempt>): Map<String, String> =
    rows.filter { it.status == "submitted" && it.score != null && it.total != null }
        .associate { it.id to "result" }
