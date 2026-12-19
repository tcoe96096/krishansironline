package online.krishansir.shared.dashboard

import online.krishansir.shared.ksolText

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import online.krishansir.shared.KsolSpace

private data class DashboardModule(val title: String, val description: String, val marker: String, val open: (() -> Unit)? = null)

@Composable
internal fun DashboardOverview(
    student: Boolean,
    openStudy: () -> Unit,
    openTests: () -> Unit,
    openGk: () -> Unit,
    openResults: () -> Unit,
    openNotifications: (() -> Unit)? = null,
    openSettings: (() -> Unit)? = null
) {
    val colors = MaterialTheme.colorScheme
    HorizontalDivider(color = colors.outlineVariant)
    Text(if (student) "YOUR LEARNING SPACE" else "TEACHING WORKSPACE",
        style = MaterialTheme.typography.labelMedium, color = colors.secondary, fontWeight = FontWeight.Bold)
    Text(if (student) "Learning dashboard" else "Teacher dashboard",
        style = MaterialTheme.typography.titleLarge)
    if (student) {
        Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = colors.primaryContainer),
            shape = MaterialTheme.shapes.large) {
            Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                Text(ksolText("Learn at your own pace", "अपनी गति से सीखें"), style = MaterialTheme.typography.titleLarge, color = colors.onPrimaryContainer)
                Text(ksolText("Find study resources, practise questions and review your results.", "अध्ययन सामग्री पढ़ें, प्रश्नों का अभ्यास करें और परिणाम देखें।"), color = colors.onPrimaryContainer)
                Button(onClick = openStudy) { Text(ksolText("Explore study material", "अध्ययन सामग्री देखें")) }
            }
        }
        Text(ksolText("Quick access", "त्वरित पहुँच"), style = MaterialTheme.typography.titleMedium)
        DashboardGrid(listOf(
            DashboardModule("Study material", "NCERT, PPT and PDF", "01", openStudy),
            DashboardModule("Online tests", "School and competitive tests", "02", openTests),
            DashboardModule("Current affairs", "Daily GK and revision", "03", openGk),
            DashboardModule("Results", "Scorecards and result PDFs", "04", openResults),
            DashboardModule("Notifications", "Announcements and updates", "05", openNotifications),
            DashboardModule("Settings", "Appearance and app updates", "06", openSettings)
        ))
        OutlinedCard(onClick = openResults, modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.outlinedCardColors(containerColor = colors.surface)) {
            Row(Modifier.padding(KsolSpace.lg), horizontalArrangement = Arrangement.spacedBy(KsolSpace.md),
                verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(ksolText("My performance", "मेरा प्रदर्शन"), style = MaterialTheme.typography.titleMedium)
                    Text(ksolText("Open Results to check verified scorecards. No progress estimate is shown here.", "सत्यापित स्कोरकार्ड के लिए परिणाम खोलें। यहाँ अनुमानित प्रगति नहीं दिखाई जाती।"),
                        style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
                }
                Text("›", style = MaterialTheme.typography.titleLarge, color = colors.primary)
            }
        }
    } else {
        Text("Layout preview · No personal data or permissions loaded", style = MaterialTheme.typography.labelMedium)
        DashboardGrid(listOf(
            DashboardModule("Assigned classes", "Approved class and subject allocations", "01"),
            DashboardModule("Study material", "Create and submit teaching material", "02"),
            DashboardModule("Assessments", "Draft assigned examinations", "03"),
            DashboardModule("Result review", "Review results where authorized", "04")
        ))
        Text("No assignments displayed until server authorization.", style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun DashboardGrid(items: List<DashboardModule>) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 300.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            items.chunked(columns).forEach { group ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    group.forEach { item ->
                        val open = item.open
                        if (open != null) {
                            OutlinedCard(onClick = open, modifier = Modifier.weight(1f),
                                colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                                ModuleContent(item)
                            }
                        } else {
                            OutlinedCard(modifier = Modifier.weight(1f)) { ModuleContent(item) }
                        }
                    }
                    repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun ModuleContent(item: DashboardModule) {
    val colors = MaterialTheme.colorScheme
    val tint = when(item.marker) {
        "02" -> colors.secondaryContainer to colors.onSecondaryContainer
        "03" -> colors.tertiaryContainer to colors.onTertiaryContainer
        else -> colors.primaryContainer to colors.onPrimaryContainer
    }
    Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
        Surface(color = tint.first, contentColor = tint.second, shape = MaterialTheme.shapes.small) {
            Box(Modifier.size(40.dp), contentAlignment = Alignment.Center) {
                Text(item.marker, style = MaterialTheme.typography.labelLarge)
            }
        }
        Text(item.title, style = MaterialTheme.typography.titleMedium)
        Text(item.description, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceVariant)
        if (item.open == null) Text("Not connected", style = MaterialTheme.typography.labelSmall)
    }
}
