package online.krishansir.shared.notifications

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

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
            Text("Notification preferences",style = MaterialTheme.typography.titleMedium)
            Text("Save your choices for future push delivery. Device notifications are not connected yet.",
                style = MaterialTheme.typography.bodySmall)
            PreferenceSwitch("Allow future push alerts",value.enabled,store != null) { change(value.copy(enabled=it)) }
            HorizontalDivider()
            val enabled = store != null && value.enabled
            PreferenceSwitch("New online tests",value.tests,enabled) { change(value.copy(tests=it)) }
            PreferenceSwitch("Study material",value.studyMaterial,enabled) { change(value.copy(studyMaterial=it)) }
            PreferenceSwitch("Practice questions",value.practiceQuestions,enabled) { change(value.copy(practiceQuestions=it)) }
            PreferenceSwitch("Daily current affairs",value.currentAffairs,enabled) { change(value.copy(currentAffairs=it)) }
            PreferenceSwitch("Result updates",value.results,enabled) { change(value.copy(results=it)) }
            PreferenceSwitch("Admin announcements",value.announcements,enabled) { change(value.copy(announcements=it)) }
            if(store == null) Text("Local preference storage unavailable.")
            if(failed) Text("Preference was not saved. Please retry.",color = MaterialTheme.colorScheme.error)
            Text("These switches do not change account settings or request OS notification permission.",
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
