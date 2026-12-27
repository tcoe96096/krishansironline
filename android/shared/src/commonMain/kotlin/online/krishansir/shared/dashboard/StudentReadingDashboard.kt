package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.ksolText
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.*

private data class ReadingCard(val item: StudyItem, val saved: RecentReading) {
    val current: Boolean get() = item.updatedAt != null && item.updatedAt == saved.version &&
        saved.page != null && saved.page in 1..item.slideCount
}

@Composable
internal fun StudentReadingDashboard(catalog: PublicCatalogClient?, pages: StudyPageClient?) {
    val service = LocalReadingProgress.current
    if(service == null || catalog == null || pages == null) return
    var owner by remember(service) { mutableStateOf<String?>(null) }
    LaunchedEffect(service) {
        while(true) { owner = service.owner(); delay(1000L) }
    }
    val currentOwner = owner ?: return
    key(currentOwner) {
        ReadingDashboardForOwner(service,currentOwner,catalog,pages)
    }
}

@Composable
private fun ReadingDashboardForOwner(service: ReadingProgressService, owner: String,
    catalog: PublicCatalogClient,pages: StudyPageClient) {
    var entries by remember { mutableStateOf<List<ReadingCard>?>(null) }
    var historyCount by remember { mutableStateOf(0) }
    var busy by remember { mutableStateOf(true) }
    var refresh by remember { mutableStateOf(0) }
    var active by remember { mutableStateOf<StudyItem?>(null) }
    LaunchedEffect(refresh,active?.id) {
        if(active != null) return@LaunchedEffect
        busy = true; entries = null; historyCount = 0
        val history = service.recent(owner)
        var verifiedEntries: List<ReadingCard>? = null
        var verifiedCount = 0
        if(history != null) {
            val published = catalog.publishedStudyItems(history.map { it.id })
            if(published is CatalogResult.Loaded) {
                val byId = published.items.associateBy { it.id }
                verifiedEntries = history.mapNotNull { row -> byId[row.id]?.let { ReadingCard(it,row) } }
                verifiedCount = history.size
            }
        }
        // A late response must never reveal another owner's reading history.
        // The owner poll changes the keyed screen; this additional check closes the
        // window before the next poll and discards all stale dashboard state.
        if (service.owner() != owner) {
            entries = null
            historyCount = 0
            active = null
            busy = false
            return@LaunchedEffect
        }
        entries = verifiedEntries
        historyCount = verifiedCount
        busy = false
    }
    Text(ksolText("My learning progress","मेरी अध्ययन प्रगति"),style=MaterialTheme.typography.titleLarge)
    if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    else if(entries == null) {
        Text(ksolText("Reading history could not be verified.","अध्ययन इतिहास सत्यापित नहीं हो सका।"))
        OutlinedButton(onClick={refresh++}) { Text(ksolText("Retry","पुनः प्रयास")) }
    } else {
        val rows = entries.orEmpty()
        val current = rows.filter { it.current }
        val complete = current.count { it.saved.percent == 100 }
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Text(ksolText("Recent study activity","हाल की अध्ययन गतिविधि"),style=MaterialTheme.typography.titleMedium)
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    SummaryCell(current.size.toString(),ksolText("Started","अध्ययन शुरू"),Modifier.weight(1f))
                    SummaryCell(complete.toString(),ksolText("Completed","पूर्ण"),Modifier.weight(1f))
                    SummaryCell((current.size-complete).toString(),ksolText("In progress","जारी"),Modifier.weight(1f))
                }
                Text(ksolText("Based on up to 50 recent records for current published document versions; not exam performance.",
                    "अधिकतम 50 हाल के रिकॉर्ड में वर्तमान प्रकाशित दस्तावेज़ों पर आधारित; यह परीक्षा प्रदर्शन नहीं है।"),style=MaterialTheme.typography.labelSmall)
                if(historyCount>rows.size) Text(ksolText("Unpublished or removed materials are excluded.","अप्रकाशित या हटाई गई सामग्री शामिल नहीं है।"),style=MaterialTheme.typography.labelSmall)
            }
        }
        val next = current.firstOrNull { it.saved.percent < 100 }
        if(next != null) {
            Text(ksolText("Continue learning","अध्ययन जारी रखें"),style=MaterialTheme.typography.titleMedium)
            ReadingTile(next) { active = next.item }
        }
        if(current.isNotEmpty()) {
            Text(ksolText("Subject-wise reading progress","विषयवार अध्ययन प्रगति"),style=MaterialTheme.typography.titleMedium)
            current.groupBy { it.item.subject }.entries.sortedBy { it.key }.forEach { (subject,items) ->
                val percent = kotlin.math.round(items.map { it.saved.percent }.average()).toInt()
                Text(subject+" · "+percent+"%",style=MaterialTheme.typography.bodyMedium)
                LinearProgressIndicator(progress={percent/100f},modifier=Modifier.fillMaxWidth())
                Text(ksolText("Average of ","औसत: ")+items.size+ksolText(" recent materials"," हाल की सामग्री"),style=MaterialTheme.typography.labelSmall)
            }
        }
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
            Text(ksolText("Recently viewed","हाल में पढ़ी गई सामग्री"),style=MaterialTheme.typography.titleMedium)
            TextButton(onClick={refresh++}) { Text(ksolText("Refresh","रिफ्रेश")) }
        }
        if(rows.isEmpty()) Text(ksolText("No recent published study materials yet.","अभी कोई हाल की प्रकाशित अध्ययन सामग्री नहीं है।"))
        rows.take(10).forEach { row -> ReadingTile(row) { active = row.item } }
        if(rows.size>10) Text(ksolText("Showing latest 10 materials.","नवीनतम 10 सामग्री दिखाई गई हैं।"),style=MaterialTheme.typography.labelSmall)
    }
    active?.let { item -> StudyReader(item,pages) { active=null } }
}

@Composable
private fun SummaryCell(value: String,label: String,modifier: Modifier) {
    Column(modifier,verticalArrangement=Arrangement.spacedBy(3.dp)) {
        Text(value,style=MaterialTheme.typography.headlineSmall,color=MaterialTheme.colorScheme.primary)
        Text(label,style=MaterialTheme.typography.labelSmall)
    }
}

@Composable
private fun ReadingTile(row: ReadingCard,open: ()->Unit) {
    OutlinedCard(onClick=open,modifier=Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            Text(row.item.title,style=MaterialTheme.typography.titleMedium)
            Text(ksolText("Class ","कक्षा ")+row.item.classLevel+" · "+row.item.subject,style=MaterialTheme.typography.bodySmall)
            if(row.current) {
                LinearProgressIndicator(progress={row.saved.percent/100f},modifier=Modifier.fillMaxWidth())
                Text(row.saved.percent.toString()+"% · "+ksolText("Page ","पृष्ठ ")+row.saved.page+" / "+row.item.slideCount,style=MaterialTheme.typography.labelMedium)
            } else Text(ksolText("New version or saved position unavailable. Open from the beginning.","नया संस्करण या सुरक्षित पृष्ठ अनुपलब्ध। शुरुआत से पढ़ें।"),style=MaterialTheme.typography.bodySmall)
            Text(ksolText("Open reader ›","रीडर खोलें ›"),color=MaterialTheme.colorScheme.primary)
        }
    }
}
