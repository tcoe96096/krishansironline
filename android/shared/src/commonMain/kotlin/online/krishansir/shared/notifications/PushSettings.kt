package online.krishansir.shared.notifications

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import online.krishansir.shared.ksolText
import online.krishansir.shared.FeedCheck
import online.krishansir.shared.PublicUpdateFeed

interface BackgroundNoticeControl {
    fun topics(): Set<String>
    fun selectTopics(next: Set<String>): Boolean
    fun optedIn(): Boolean
    fun scheduled(): Boolean
    fun lastCheck(): String?
    fun openSettings(): Boolean
    fun active(): Boolean
    fun enable(value: Boolean, done: (Boolean) -> Unit)
}

@Composable
internal fun PushSettings(store: PushPreferenceStore?, foreground: Boolean = true,
    resultsAvailable: Boolean = false, onResultConsent: (Boolean) -> Unit = {}) {
    var value by remember(store) { mutableStateOf(PushPreferenceCodec.decode(runCatching { store?.read() }.getOrNull())) }
    var failed by remember(store) { mutableStateOf(false) }
    fun change(next: PushPreferences) {
        val saved = runCatching { store?.write(PushPreferenceCodec.encode(next)) == true }.getOrDefault(false)
        failed = !saved
        if(saved) {
            value = next
            onResultConsent(next.allows("result"))
        }
    }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(ksolText("In-app alert preferences","ऐप अलर्ट की प्राथमिकताएँ"),style = MaterialTheme.typography.titleMedium)
            Text(ksolText("Inbox alerts appear while you use KSOL.","इनबॉक्स अलर्ट ऐप का उपयोग करते समय दिखाई देते हैं।"),
                style = MaterialTheme.typography.bodySmall)
            PreferenceSwitch(ksolText("Allow in-app alerts","ऐप में अलर्ट दिखाएँ"),value.enabled,store != null) { change(value.copy(enabled=it)) }
            HorizontalDivider()
            val enabled = store != null && value.enabled
            PreferenceSwitch(ksolText("New online tests","नए ऑनलाइन टेस्ट"),value.tests,enabled) { change(value.copy(tests=it)) }
            PreferenceSwitch(ksolText("Study material","अध्ययन सामग्री"),value.studyMaterial,enabled) { change(value.copy(studyMaterial=it)) }
            PreferenceSwitch(ksolText("Practice questions","अभ्यास प्रश्न"),value.practiceQuestions,enabled) { change(value.copy(practiceQuestions=it)) }
            PreferenceSwitch(ksolText("Admin announcements","एडमिन घोषणाएँ"),value.announcements,enabled) { change(value.copy(announcements=it)) }
            if (resultsAvailable) {
                PreferenceSwitch(ksolText("New results in this app","ऐप में नए रिजल्ट"), value.results, enabled) {
                    change(value.copy(results=it))
                }
                Text(ksolText("While signed in, check for new scores on this device. The first check is silent. No lock-screen alerts.",
                    "लॉगिन रहने पर यह डिवाइस नए नतीजे जाँचेगा। पहली जाँच पर और लॉक स्क्रीन पर कोई अलर्ट नहीं आएगा।"),
                    style = MaterialTheme.typography.bodySmall)
            }
            if (store is BackgroundNoticeControl) {
                HorizontalDivider()
                var selected by remember(store) { mutableStateOf(store.topics()) }
                var optedIn by remember(store) { mutableStateOf(store.optedIn()) }
                var ready by remember(store) { mutableStateOf(false) }
                var scheduled by remember(store) { mutableStateOf(false) }
                var lastCheck by remember(store) { mutableStateOf<String?>(null) }
                var waiting by remember(store) { mutableStateOf(false) }
                var failedChange by remember(store) { mutableStateOf(false) }
                fun syncStatus() {
                    selected = store.topics()
                    optedIn = store.optedIn()
                    ready = store.active()
                    scheduled = optedIn && store.scheduled()
                    lastCheck = store.lastCheck()
                }
                LaunchedEffect(store, foreground) {
                    if (foreground) {
                        failedChange = false
                        syncStatus()
                        while (true) {
                            kotlinx.coroutines.delay(5000L)
                            if (optedIn && !waiting) syncStatus()
                        }
                    }
                }
                fun changeSchedule(requested: Boolean) {
                    waiting = true
                    store.enable(requested) { ok ->
                        syncStatus()
                        failedChange = !ok
                        waiting = false
                    }
                }
                PreferenceSwitch(ksolText("Background public updates", "ऐप बंद होने पर सार्वजनिक अपडेट"), optedIn, !waiting) { changeSchedule(it) }
                Text(ksolText("Checks are requested about hourly. Your device decides when they run. The first check for each topic is silent.",
                    "जाँच का अनुरोध लगभग हर घंटे होता है। डिवाइस इसका समय तय करता है। हर श्रेणी की पहली जाँच पर अलर्ट नहीं आएगा।"),
                    style = MaterialTheme.typography.labelSmall)
                val labels = mapOf(
                    "tests" to ksolText("Public tests", "सार्वजनिक टेस्ट"),
                    "study" to ksolText("Public study materials", "सार्वजनिक अध्ययन सामग्री"),
                    "notices" to ksolText("Public announcements", "सार्वजनिक घोषणाएँ"),
                    "current_affairs" to ksolText("Current affairs", "करेंट अफेयर्स")
                )
                for ((key, label) in labels) {
                    val checked = key in selected
                    PreferenceSwitch(label, checked, !waiting && (!checked || selected.size > 1)) { on ->
                        failedChange = !store.selectTopics(if (on) selected + key else selected - key)
                        syncStatus()
                    }
                }
                key(selected, foreground) {
                    if (foreground) PublicFeedCheck(selected, labels, !waiting)
                }
                if (selected.size == 1) Text(ksolText("Use the background switch above to stop all checks.",
                    "सभी जाँच रोकने के लिए ऊपर का बैकग्राउंड स्विच बंद करें।"), style = MaterialTheme.typography.labelSmall)
                if (optedIn && !ready) {
                    Text(ksolText("Check notification and background permissions. You can still turn off checks above.", "सूचना और बैकग्राउंड की अनुमति जाँचें। ऊपर के स्विच से जाँच बंद कर सकते हैं।"))
                } else if (optedIn && !scheduled) {
                    OutlinedButton(enabled = !waiting, onClick = { changeSchedule(true) }) {
                        Text(ksolText("Restart missing schedule", "जाँच फिर चालू करें"))
                    }
                } else if (optedIn) {
                    Text(lastCheck?.let { ksolText("Last full check", "पिछली पूरी जाँच") + " · " + it }
                        ?: ksolText("Waiting for the first full check", "पहली पूरी जाँच बाकी है"), style = MaterialTheme.typography.labelMedium)
                }
                if (failedChange) Text(ksolText("Change failed. Check permissions and retry.", "बदलाव नहीं हुआ। अनुमति जाँचकर फिर प्रयास करें।"), color = MaterialTheme.colorScheme.error)
                if (failedChange || (optedIn && !ready)) {
                    TextButton(onClick = { failedChange = !store.openSettings() }) {
                        Text(ksolText("Device settings", "डिवाइस सेटिंग"))
                    }
                }
            }
            if(store == null) Text(ksolText("Local preference storage unavailable.","स्थानीय प्राथमिकता भंडारण उपलब्ध नहीं है।"))
            if(failed) Text(ksolText("Preference was not saved. Retry.","प्राथमिकता सुरक्षित नहीं हुई। पुनः प्रयास करें।"),color = MaterialTheme.colorScheme.error)
            Text(ksolText("These settings are saved on this device. All eligible notices remain in the inbox.","ये विकल्प इसी डिवाइस पर सेव होते हैं। सभी पात्र सूचनाएँ इनबॉक्स में रहेंगी।"),
                style = MaterialTheme.typography.labelSmall)
        }
    }
}
@Composable
private fun PublicFeedCheck(selected: Set<String>, labels: Map<String, String>, enabled: Boolean) {
    var request by remember { mutableStateOf(0) }
    var checking by remember { mutableStateOf(false) }
    var report by remember { mutableStateOf<Map<String, FeedCheck>>(emptyMap()) }
    LaunchedEffect(request) {
        if (request == 0) return@LaunchedEffect
        try {
            report = PublicUpdateFeed.checkSummary(selected, PublicUpdateFeed.refreshPublic(selected))
        } finally {
            checking = false
        }
    }
    OutlinedButton(enabled = enabled && !checking && PublicUpdateFeed.valid(selected), onClick = {
        if (!checking) {
            checking = true
            report = emptyMap()
            request++
        }
    }) {
        Text(if (checking) ksolText("Checking feeds…", "जाँच जारी है…")
            else ksolText("Check selected feeds now", "चुनी हुई फ़ीड अभी जाँचें"))
    }
    if (report.isNotEmpty()) {
        for ((topic, label) in labels) {
            val status = report[topic] ?: continue
            val detail = when (status) {
                FeedCheck.Unavailable -> ksolText("Could not verify", "पुष्टि नहीं हुई")
                FeedCheck.Connected -> ksolText("Connected", "उपलब्ध")
                is FeedCheck.Archive -> ksolText("Latest month", "नवीनतम महीना") + " " + status.month +
                    " · " + status.count + ksolText(" articles", " लेख")
            }
            Text(label + " · " + detail, style = MaterialTheme.typography.bodyMedium,
                color = if (status == FeedCheck.Unavailable) MaterialTheme.colorScheme.error
                    else MaterialTheme.colorScheme.onSurface)
        }
        Text(ksolText("This checks public feeds only. It does not send alerts or change scheduled checks.",
            "यह केवल सार्वजनिक फ़ीड की जाँच है। इससे अलर्ट नहीं भेजे जाते और तय जाँच नहीं बदलती।"),
            style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun PreferenceSwitch(label: String, checked: Boolean, enabled: Boolean, change: (Boolean)->Unit) {
    Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
        Text(label,Modifier.weight(1f),style = MaterialTheme.typography.bodyMedium)
        Switch(checked=checked,onCheckedChange=change,enabled=enabled)
    }
}
