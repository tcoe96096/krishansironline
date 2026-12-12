package online.krishansir.shared.notifications

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import online.krishansir.shared.ksolText

interface BackgroundNoticeControl {
    fun active(): Boolean
    fun enable(value: Boolean, done: (Boolean) -> Unit)
}

@Composable
internal fun PushSettings(store: PushPreferenceStore?) {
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
            Text(ksolText("Alerts for new unread notices while using KSOL. No device push delivery when the app is closed.","KSOL उपयोग करते समय नई अपठित सूचनाओं के अलर्ट। ऐप बंद होने पर डिवाइस पुश उपलब्ध नहीं है।"),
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
                var active by remember(store) { mutableStateOf(store.active()) }
                var waiting by remember { mutableStateOf(false) }
                var denied by remember { mutableStateOf(false) }
                PreferenceSwitch(ksolText("Background public updates", "ऐप बंद होने पर सार्वजनिक अपडेट"), active, !waiting) { requested ->
                    waiting = true
                    store.enable(requested) { ok ->
                        active = store.active()
                        denied = !ok
                        waiting = false
                    }
                }
                Text(ksolText("Separate hourly checks for public tests, study material and announcements. Android may delay delivery. No private results.",
                    "सार्वजनिक टेस्ट, अध्ययन सामग्री और घोषणाओं की अलग से हर घंटे जाँच। Android में देरी हो सकती है। निजी परिणाम शामिल नहीं हैं।"),
                    style = MaterialTheme.typography.labelSmall)
                if (denied) Text(ksolText("Check notification permission in Android settings and retry.", "Android सेटिंग में सूचना की अनुमति जाँचकर फिर प्रयास करें।"), color = MaterialTheme.colorScheme.error)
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
