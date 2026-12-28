package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText

/** Only the selected workspace is composed; personal modules do not all fetch at once. */
@Composable
internal fun StudentWorkspaceNavigation(selected: String, onSelect: (String) -> Unit) {
    val items = listOf(
        "overview" to ksolText("Overview", "अवलोकन"),
        "learning" to ksolText("Learning", "अध्ययन"),
        "revision" to ksolText("Revision", "रिवीजन"),
        "saved" to ksolText("Saved", "सुरक्षित"),
        "performance" to ksolText("Results", "प्रदर्शन"),
        "account" to ksolText("Account", "खाता")
    )
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = .55f)
    ) {
        Column(Modifier.padding(6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val columns = if (maxWidth >= 600.dp) 6 else if (maxWidth >= 300.dp) 3 else 2
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    items.chunked(columns).forEach { group ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            group.forEach { (id, label) ->
                                FilterChip(
                                    selected = selected == id,
                                    onClick = { onSelect(id) },
                                    label = {
                                        Text(
                                            label,
                                            style = MaterialTheme.typography.labelMedium,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun StudentWorkspaceQuickAccess(
    openStudy: () -> Unit,
    openTests: () -> Unit,
    openGk: () -> Unit,
    openResults: () -> Unit,
    openNotifications: () -> Unit,
    openSettings: () -> Unit,
    openVideos: (() -> Unit)? = null,
    openBooks: (() -> Unit)? = null,
    openCompetitive: (() -> Unit)? = null
) {
    val items = listOf(
        ksolText("Study material", "अध्ययन सामग्री") to openStudy,
        ksolText("Online tests", "ऑनलाइन टेस्ट") to openTests,
        ksolText("Current affairs", "समसामयिकी") to openGk,
        ksolText("Scorecards", "स्कोरकार्ड") to openResults,
        ksolText("Notifications", "सूचनाएँ") to openNotifications,
        ksolText("Settings", "सेटिंग्स") to openSettings
    ) + listOfNotNull(
        openVideos?.let { ksolText("Video classes", "वीडियो कक्षाएँ") to it },
        openBooks?.let { ksolText("Digital library", "डिजिटल पुस्तकालय") to it },
        openCompetitive?.let { ksolText("Competitive exams", "प्रतियोगी परीक्षाएँ") to it }
    )
    Text(ksolText("Quick access", "त्वरित पहुँच"), style = MaterialTheme.typography.titleMedium)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 600.dp) 3 else if (maxWidth >= 280.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items.chunked(columns).forEach { group ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    group.forEach { (label, open) ->
                        OutlinedButton(
                            onClick = open,
                            modifier = Modifier.weight(1f).heightIn(min = KsolSpace.touch),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    label,
                                    Modifier.weight(1f),
                                    style = MaterialTheme.typography.labelLarge,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text("›", color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                    repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}
