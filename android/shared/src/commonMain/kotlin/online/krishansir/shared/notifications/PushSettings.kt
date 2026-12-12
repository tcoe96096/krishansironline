package online.krishansir.shared.notifications

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import online.krishansir.shared.ksolText

interface BackgroundNoticeControl {
    fun optedIn(): Boolean
    fun scheduled(): Boolean
    fun lastCheck(): String?
    fun openSettings(): Boolean
    fun active(): Boolean
    fun enable(value: Boolean, done: (Boolean) -> Unit)
}

@Composable
internal fun PushSettings(store: PushPreferenceStore?, foreground: Boolean = true) {
    var value by remember(store) { mutableStateOf(PushPreferenceCodec.decode(runCatching { store?.read() }.getOrNull())) }
    var failed by remember(store) { mutableStateOf(false) }
    fun change(next: PushPreferences) {
        val saved = runCatching { store?.write(PushPreferenceCodec.encode(next)) == true }.getOrDefault(false)
        failed = !saved
        if(saved) value = next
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
            if (store is BackgroundNoticeControl) {
                HorizontalDivider()
                var optedIn by remember(store) { mutableStateOf(store.optedIn()) }
                var ready by remember(store) { mutableStateOf(false) }
                var scheduled by remember(store) { mutableStateOf(false) }
                var lastCheck by remember(store) { mutableStateOf<String?>(null) }
                var waiting by remember(store) { mutableStateOf(false) }
                var failedChange by remember(store) { mutableStateOf(false) }
                fun syncStatus() {
                    optedIn = store.optedIn()
                    ready = store.active()
                    scheduled = optedIn && store.scheduled()
                    lastCheck = store.lastCheck()
                }
                LaunchedEffect(store, foreground) {
                    if (foreground) {
                        failedChange = false
                        syncStatus()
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
                Text(ksolText("Hourly checks for public tests, study materials and announcements. Android may delay checks. The first check records existing items silently.",
                    "हर घंटे सार्वजनिक टेस्ट, अध्ययन सामग्री और घोषणाओं की जाँच। Android में देरी हो सकती है। पहली जाँच में पुरानी सामग्री का अलर्ट नहीं आएगा।"),
                    style = MaterialTheme.typography.labelSmall)
                if (optedIn && !ready) {
                    Text(ksolText("Android notifications are blocked. You can still turn off checks above.", "Android में सूचनाएँ बंद हैं। ऊपर के स्विच से जाँच बंद कर सकते हैं।"))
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
                        Text(ksolText("Android notification settings", "Android सूचना सेटिंग"))
                    }
                }
            }
            if(store == null) Text(ksolText("Local preference storage unavailable.","स्थानीय प्राथमिकता भंडारण उपलब्ध नहीं है।"))
            if(failed) Text(ksolText("Preference was not saved. Retry.","प्राथमिकता सुरक्षित नहीं हुई। पुनः प्रयास करें।"),color = MaterialTheme.colorScheme.error)
            Text(ksolText("These device-local choices apply only to new inbox alerts. All eligible notices remain in the inbox. Result and current affairs push alerts are not active.","ये स्थानीय विकल्प केवल नए इनबॉक्स अलर्ट के लिए हैं। सभी पात्र सूचनाएँ इनबॉक्स में रहेंगी। परिणाम और करेंट अफेयर्स पुश सक्रिय नहीं हैं।"),
                style = MaterialTheme.typography.labelSmall)
        }
    }
}
@Composable
private fun PreferenceSwitch(label: String, checked: Boolean, enabled: Boolean, change: (Boolean)->Unit) {
    Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
        Text(label,Modifier.weight(1f),style = MaterialTheme.typography.bodyMedium)
        Switch(checked=checked,onCheckedChange=change,enabled=enabled)
    }
}
