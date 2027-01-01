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
internal fun StudentCategoryHeader(
    name: String,
    category: String,
    classLevel: String?,
    exams: List<String>,
    course: String?,
    learningInterest: String?,
    primaryActionLabel: String,
    onPrimaryAction: () -> Unit
) {
    val badge = when (category) {
        "school" -> ksolText("School Student", "स्कूली विद्यार्थी") +
            (classLevel?.let { " · " + ksolText("Class $it", "कक्षा $it") }.orEmpty())
        "competitive" -> ksolText("Competitive Exams", "प्रतियोगी परीक्षाएँ") +
            exams.firstOrNull()?.let { " · $it" }.orEmpty() +
            (if (exams.size > 1) " (+${exams.size - 1})" else "")
        "higher" -> ksolText("College / University", "कॉलेज / विश्वविद्यालय") +
            (course?.let { " · $it" }.orEmpty())
        else -> ksolText("General Learner", "सामान्य शिक्षार्थी") +
            (learningInterest?.let { " · $it" }.orEmpty())
    }
    Surface(
        color = MaterialTheme.colorScheme.primaryContainer,
        contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            Modifier.padding(KsolSpace.md),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    ksolText("Welcome, $name", "नमस्ते, $name"),
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    badge,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            TextButton(onClick = onPrimaryAction) {
                Text(primaryActionLabel, maxLines = 1)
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
    openCompetitive: (() -> Unit)? = null,
    learnerCategory: String? = null
) {
    val allItems = when (learnerCategory) {
        "competitive" -> listOfNotNull(
            openCompetitive?.let { ksolText("My exams", "मेरी परीक्षाएँ") to it },
            ksolText("Online tests", "ऑनलाइन टेस्ट") to openTests,
            ksolText("Current affairs", "समसामयिकी") to openGk,
            ksolText("Scorecards", "स्कोरकार्ड") to openResults,
            ksolText("Study material", "अध्ययन सामग्री") to openStudy,
            openVideos?.let { ksolText("Video classes", "वीडियो कक्षाएँ") to it },
            ksolText("Notifications", "सूचनाएँ") to openNotifications,
            ksolText("Settings", "सेटिंग्स") to openSettings
        )
        "higher" -> listOfNotNull(
            ksolText("Study material", "अध्ययन सामग्री") to openStudy,
            openBooks?.let { ksolText("Digital library", "डिजिटल पुस्तकालय") to it },
            openVideos?.let { ksolText("Video classes", "वीडियो कक्षाएँ") to it },
            ksolText("Current affairs", "समसामयिकी") to openGk,
            ksolText("Notifications", "सूचनाएँ") to openNotifications,
            ksolText("Settings", "सेटिंग्स") to openSettings
        )
        "general" -> listOfNotNull(
            openBooks?.let { ksolText("Digital library", "डिजिटल पुस्तकालय") to it },
            ksolText("Study material", "अध्ययन सामग्री") to openStudy,
            ksolText("Current affairs", "समसामयिकी") to openGk,
            openVideos?.let { ksolText("Video classes", "वीडियो कक्षाएँ") to it },
            ksolText("Notifications", "सूचनाएँ") to openNotifications,
            ksolText("Settings", "सेटिंग्स") to openSettings
        )
        else -> listOf(
            ksolText("Study material", "अध्ययन सामग्री") to openStudy,
            ksolText("Online tests", "ऑनलाइन टेस्ट") to openTests,
            ksolText("Current affairs", "समसामयिकी") to openGk,
            ksolText("Scorecards", "स्कोरकार्ड") to openResults,
            ksolText("Notifications", "सूचनाएँ") to openNotifications,
            ksolText("Settings", "सेटिंग्स") to openSettings
        ) + listOfNotNull(
            openVideos?.let { ksolText("Video classes", "वीडियो कक्षाएँ") to it },
            openBooks?.let { ksolText("Digital library", "डिजिटल पुस्तकालय") to it },
            if (learnerCategory == "school") null else openCompetitive?.let { ksolText("Competitive exams", "प्रतियोगी परीक्षाएँ") to it }
        )
    }
    Text(ksolText("Quick access", "त्वरित पहुँच"), style = MaterialTheme.typography.titleMedium)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 600.dp) 3 else if (maxWidth >= 280.dp) 2 else 1
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            allItems.chunked(columns).forEach { group ->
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
