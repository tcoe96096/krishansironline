package online.krishansir.shared

import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.catalog.PublicCatalogClient

// Local builds remain disconnected. CI replaces these two public values only.
internal object PublicHomeConfig {
    const val url = ""
    const val key = ""
}

internal fun createPublicHomeCatalog(): PublicCatalogClient? =
    if (PublicHomeConfig.url.isBlank() || PublicHomeConfig.key.isBlank()) null
    else runCatching { PublicCatalogClient(MobileAuthConfig(PublicHomeConfig.url, PublicHomeConfig.key)) }.getOrNull()
