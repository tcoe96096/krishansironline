package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.KsolEmptyState
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.KsolStatusBanner
import online.krishansir.shared.catalog.*
import online.krishansir.shared.ksolText
import online.krishansir.shared.study.*

private data class ReadingCard(val item: StudyItem, val saved: RecentReading) {
    val current: Boolean
        get() = item.updatedAt != null && item.updatedAt == saved.version &&
            saved.page != null && saved.page in 1..item.slideCount
}

@Composable
internal fun StudentReadingDashboard(catalog: PublicCatalogClient?, pages: StudyPageClient?) {
    val service = LocalReadingProgress.current
    if (service == null || catalog == null || pages == null) return
    var owner by remember(service) { mutableStateOf<String?>(null) }
    LaunchedEffect(service) {
        while (true) { owner = service.owner(); delay(1000L) }
    }
    val currentOwner = owner ?: return
    key(currentOwner) {
        ReadingDashboardForOwner(service, currentOwner, catalog, pages)
    }
}

@Composable
private fun ReadingDashboardForOwner(
    service: ReadingProgressService,
    owner: String,
    catalog: PublicCatalogClient,
    pages: StudyPageClient
) {
    var entries by remember { mutableStateOf<List<ReadingCard>?>(null) }
    var historyCount by remember { mutableStateOf(0) }
    var busy by remember { mutableStateOf(true) }
    var refresh by remember { mutableStateOf(0) }
    var active by remember { mutableStateOf<StudyItem?>(null) }
    var statusFilter by remember { mutableStateOf("all") }
    LaunchedEffect(refresh, active?.id) {
        if (active != null) return@LaunchedEffect
        busy = true; entries = null
        val history = service.recent(owner)
        if (history != null) {
            val published = catalog.publishedStudyItems(history.map { it.id })
            if (published is CatalogResult.Loaded && service.owner() == owner) {
                val byId = published.items.associateBy { it.id }
                entries = history.mapNotNull { row -> byId[row.id]?.let { ReadingCard(it, row) } }
                historyCount = history.size
            }
        }
        busy = false
    }
    Text(ksolText("My learning progress", "मेरी अध्ययन प्रगति"), style = MaterialTheme.typography.titleLarge)
    if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    else if (entries == null) {
        KsolStatusBanner(
            message = ksolText("Reading history could not be verified.", "अध्ययन इतिहास सत्यापित नहीं हो सका।"),
            isError = true,
            actionLabel = ksolText("Retry", "पुनः प्रयास"),
            onAction = { refresh++ }
        )
    } else {
        val rows = entries.orEmpty()
        val current = remember(rows) { rows.filter { it.current } }
        val complete = remember(current) { current.count { it.saved.percent == 100 } }
        val subjectGroups = remember(current) {
            current.groupBy { it.item.subject }.entries.sortedBy { it.key }
        }
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                Text(ksolText("Recent study activity", "हाल की अध्ययन गतिविधि"), style = MaterialTheme.typography.titleMedium)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    SummaryCell(current.size.toString(), ksolText("Started", "अध्ययन शुरू"), Modifier.weight(1f))
                    SummaryCell(complete.toString(), ksolText("Completed", "पूर्ण"), Modifier.weight(1f))
                    SummaryCell((current.size - complete).toString(), ksolText("In progress", "जारी"), Modifier.weight(1f))
                }
                Text(
                    ksolText(
                        "Based on up to 50 recent records for current published document versions; not exam performance.",
                        "अधिकतम 50 हाल के रिकॉर्ड में वर्तमान प्रकाशित दस्तावेज़ों पर आधारित; यह परीक्षा प्रदर्शन नहीं है।"
                    ),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (historyCount > rows.size) {
                    Text(
                        ksolText("Unpublished or removed materials are excluded.", "अप्रकाशित या हटाई गई सामग्री शामिल नहीं है।"),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        val next = remember(current) { current.firstOrNull { it.saved.percent < 100 } }
        if (next != null) {
            Text(ksolText("Continue learning", "अध्ययन जारी रखें"), style = MaterialTheme.typography.titleMedium)
            ReadingTile(next) { active = next.item }
        }
        if (subjectGroups.isNotEmpty()) {
            Text(ksolText("Subject-wise reading progress", "विषयवार अध्ययन प्रगति"), style = MaterialTheme.typography.titleMedium)
            subjectGroups.forEach { (subject, items) ->
                val percent = kotlin.math.round(items.map { it.saved.percent }.average()).toInt()
                val progressDesc = ksolText("$subject reading progress $percent percent", "$subject अध्ययन प्रगति $percent प्रतिशत")
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("$subject · $percent%", style = MaterialTheme.typography.bodyMedium)
                    LinearProgressIndicator(
                        progress = { percent / 100f },
                        modifier = Modifier.fillMaxWidth().semantics { contentDescription = progressDesc }
                    )
                    Text(
                        ksolText("Average of ", "औसत: ") + items.size + ksolText(" recent materials", " हाल की सामग्री"),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(ksolText("Recently viewed", "हाल में पढ़ी गई सामग्री"), style = MaterialTheme.typography.titleMedium)
            TextButton(onClick = { refresh++ }) { Text(ksolText("Refresh", "रिफ्रेश")) }
        }
        if (rows.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(
                    "all" to ksolText("All", "सभी"),
                    "progress" to ksolText("In progress", "जारी"),
                    "done" to ksolText("Completed", "पूर्ण")
                ).forEach { (key, label) ->
                    FilterChip(selected = statusFilter == key, onClick = { statusFilter = key }, label = { Text(label) })
                }
            }
        }
        val filteredRows = remember(rows, statusFilter) {
            when (statusFilter) {
                "progress" -> rows.filter { it.current && it.saved.percent < 100 }
                "done" -> rows.filter { it.current && it.saved.percent == 100 }
                else -> rows
            }
        }
        if (filteredRows.isEmpty()) {
            KsolEmptyState(
                title = if (rows.isEmpty()) ksolText("No recent published study materials yet.", "अभी कोई हाल की प्रकाशित अध्ययन सामग्री नहीं है।")
                else ksolText("No materials match this filter.", "इस फ़िल्टर से कोई सामग्री मेल नहीं खाती।")
            )
        }
        filteredRows.take(10).forEach { row -> ReadingTile(row) { active = row.item } }
        if (filteredRows.size > 10) {
            Text(
                ksolText("Showing latest 10 materials.", "नवीनतम 10 सामग्री दिखाई गई हैं।"),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
    active?.let { item -> StudyReader(item, pages) { active = null } }
}

@Composable
private fun SummaryCell(value: String, label: String, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(value, style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary)
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun ReadingTile(row: ReadingCard, open: () -> Unit) {
    OutlinedCard(onClick = open, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(row.item.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(
                ksolText("Class ", "कक्षा ") + row.item.classLevel + " · " + row.item.subject,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (row.current) {
                val desc = ksolText("${row.item.title} ${row.saved.percent} percent complete", "${row.item.title} ${row.saved.percent} प्रतिशत पूर्ण")
                LinearProgressIndicator(
                    progress = { row.saved.percent / 100f },
                    modifier = Modifier.fillMaxWidth().semantics { contentDescription = desc }
                )
                Text(
                    "${row.saved.percent}% · ${ksolText("Page ", "पृष्ठ ")}${row.saved.page} / ${row.item.slideCount}",
                    style = MaterialTheme.typography.labelMedium
                )
            } else {
                Text(
                    ksolText("New version or saved position unavailable. Open from the beginning.", "नया संस्करण या सुरक्षित पृष्ठ अनुपलब्ध। शुरुआत से पढ़ें।"),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Text(ksolText("Open reader ›", "रीडर खोलें ›"), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
        }
    }
}
