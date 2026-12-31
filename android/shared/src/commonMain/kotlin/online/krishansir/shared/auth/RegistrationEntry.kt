package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import online.krishansir.shared.ksolText

/** Existing first-party registration pages, used for teacher portal or disconnected fallback builds. */
internal object RegistrationRoutes {
    const val STUDENT = "https://krishansir.online/student-dashboard/"
    const val TEACHER = "https://krishansir.online/teacher-registration/"
    fun forRole(student: Boolean): String = if(student) STUDENT else TEACHER
}

@Composable
internal fun RegistrationEntry(student: Boolean) {
    val browser = LocalUriHandler.current
    var failed by remember(student) { mutableStateOf(false) }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            Text(if(student) ksolText("New student registration", "नया विद्यार्थी पंजीकरण") else ksolText("New teacher registration", "नया शिक्षक पंजीकरण"),
                style=MaterialTheme.typography.titleMedium)
            Text(if(student) ksolText("Register through the existing KSOL website. Available categories and contact requirements are controlled by the website.", "मौजूदा KSOL वेबसाइट से पंजीकरण करें। श्रेणियाँ और संपर्क नियम वेबसाइट द्वारा नियंत्रित हैं।")
                else ksolText("Apply through the existing KSOL teacher registration portal. Google verification does not replace teacher approval.", "मौजूदा KSOL शिक्षक पंजीकरण पोर्टल से आवेदन करें। Google सत्यापन शिक्षक स्वीकृति का विकल्प नहीं है।"),
                style=MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick={
                failed = runCatching { browser.openUri(RegistrationRoutes.forRole(student)) }.isFailure
            }, modifier=Modifier.fillMaxWidth()) {
                Text(if(student) ksolText("Open student registration", "विद्यार्थी पंजीकरण खोलें") else ksolText("Open teacher registration", "शिक्षक पंजीकरण खोलें"))
            }
            Text(ksolText("Opens krishansir.online in your browser. Return to the app after registration.", "आपके ब्राउज़र में krishansir.online खुलेगा। पंजीकरण के बाद ऐप पर लौटें।"),
                style=MaterialTheme.typography.labelSmall)
            if(failed) Text(ksolText("The website could not be opened.", "वेबसाइट नहीं खुल सकी।"),color=MaterialTheme.colorScheme.error)
        }
    }
}
