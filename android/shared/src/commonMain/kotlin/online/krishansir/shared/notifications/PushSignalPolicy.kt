package online.krishansir.shared.notifications

/**
 * Review-only, transport-neutral wake-up contract. A remote push is untrusted.
 * No payload-supplied identity, title, result, URL or route is accepted.
 * A future platform receiver must verify an active account-bound registration
 * and then load the existing authenticated inbox; this does not register a device.
 */
internal object PushSignalPolicy {
    private val categories = setOf("test", "material", "question", "current_affairs", "result", "manual", "notice")
    fun requestedCategory(data: Map<String, String>): String? {
        if (data.keys != setOf("v", "kind", "category") || data["v"] != "1" || data["kind"] != "inbox_refresh")
            return null
        return data["category"]?.takeIf { it in categories }
    }
    /** No push content may be displayed on the basis of this signal alone. */
    fun shouldRefresh(data: Map<String, String>, preferences: PushPreferences,
        deliveryConfigured: Boolean, osAuthorized: Boolean, currentAccountBindingVerified: Boolean): Boolean {
        if (!deliveryConfigured || !osAuthorized || !currentAccountBindingVerified) return false
        return requestedCategory(data)?.let(preferences::allows) == true
    }
}
