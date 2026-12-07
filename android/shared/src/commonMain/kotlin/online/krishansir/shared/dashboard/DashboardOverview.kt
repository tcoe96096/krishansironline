package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

private data class DashboardModule(val title: String, val description: String, val open: (() -> Unit)? = null)

@Composable
internal fun DashboardOverview(
    student: Boolean,
    openStudy: () -> Unit,
    openTests: () -> Unit,
    openGk: () -> Unit,
    openResults: () -> Unit
) {
    HorizontalDivider()
    Text(if (student) "Student dashboard" else "Teacher dashboard",
        style = MaterialTheme.typography.titleLarge)
    Text("Layout preview · No personal data or permissions loaded",
        style = MaterialTheme.typography.labelMedium)
    if (student) {
        DashboardCard("My profile", "Account details will appear after live verification.")
        DashboardGrid(listOf(
            DashboardModule("Study material", "NCERT, PPT and PDF", openStudy),
            DashboardModule("Online tests", "School and competitive tests", openTests),
            DashboardModule("Current affairs", "Daily GK and revision", openGk),
            DashboardModule("Results", "Scorecards and result PDFs", openResults)
        ))
        DashboardCard("My examinations", "Attempt history and progress are not connected.")
    } else {
        DashboardCard("Teacher profile", "Name, photo, Employee ID and approval status will appear after verification.")
        DashboardGrid(listOf(
            DashboardModule("Assigned classes", "Approved class and subject allocations"),
            DashboardModule("Study material", "Create and submit teaching material"),
            DashboardModule("Assessments", "Draft assigned examinations"),
            DashboardModule("Result review", "Review results where authorized")
        ))
        DashboardCard("Work assignments", "No assignments displayed until server authorization.")
    }
}

@Composable
private fun DashboardGrid(items: List<DashboardModule>) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 340.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items.chunked(columns).forEach { group ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    group.forEach { item ->
                        DashboardCard(item.title, item.description, Modifier.weight(1f), item.open)
                    }
                    repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun DashboardCard(title: String, description: String, modifier: Modifier = Modifier.fillMaxWidth(),
    open: (() -> Unit)? = null) {
    if (open != null) {
        ElevatedCard(onClick = open, modifier = modifier) { ModuleContent(title, description, true) }
    } else {
        OutlinedCard(modifier = modifier) { ModuleContent(title, description, false) }
    }
}

@Composable
private fun ModuleContent(title: String, description: String, navigable: Boolean) {
    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Text(description, style = MaterialTheme.typography.bodySmall)
        if (!navigable) Text("Not connected", style = MaterialTheme.typography.labelSmall)
    }
}
