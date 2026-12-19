package online.krishansir.shared

import online.krishansir.shared.auth.MobileAuthConfig
import online.krishansir.shared.catalog.PublicCatalogClient
import online.krishansir.shared.study.StudyPageClient

// Local builds remain disconnected. CI replaces these two public values only.
internal object PublicHomeConfig {
    const val url = ""
    const val key = ""
    const val studentPilot = false
    const val resultPilot = false
    const val noticePilot = false
    // Receipt writes remain disabled until the owner-scoped Production RLS migration is applied.
    const val supportReceiptsEnabled = false
    // Keep off until authenticated native snapshot/start RPCs and server expiry are verified.
    const val officialExamResume = false
    const val officialExamStart = false
}

internal fun createPublicHomeCatalog(): PublicCatalogClient? =
    if (PublicHomeConfig.url.isBlank() || PublicHomeConfig.key.isBlank()) null
    else runCatching { PublicCatalogClient(MobileAuthConfig(PublicHomeConfig.url, PublicHomeConfig.key)) }.getOrNull()

internal fun createPublicStudyPages(): StudyPageClient? =
    if (PublicHomeConfig.url.isBlank() || PublicHomeConfig.key.isBlank()) null
    else runCatching { StudyPageClient(MobileAuthConfig(PublicHomeConfig.url, PublicHomeConfig.key)) }.getOrNull()

/** Explicit development-only opt-in. No private endpoints are enabled by default. */
internal fun createStudentPilotConfig(): MobileAuthConfig? =
    if (!PublicHomeConfig.studentPilot) null
    else runCatching { MobileAuthConfig(PublicHomeConfig.url, PublicHomeConfig.key) }.getOrNull()
