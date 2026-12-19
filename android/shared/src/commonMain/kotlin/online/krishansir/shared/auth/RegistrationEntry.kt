package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp

/** Existing first-party registration pages, not a new native signup endpoint. */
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
            Text(if(student) "New student registration" else "New teacher registration",
                style=MaterialTheme.typography.titleMedium)
            Text(if(student) "Register through the existing KSOL website. Available categories and contact requirements are controlled by the website."
                else "Apply through the existing KSOL teacher registration portal. Google verification does not replace teacher approval.",
                style=MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick={
                failed = runCatching { browser.openUri(RegistrationRoutes.forRole(student)) }.isFailure
            }, modifier=Modifier.fillMaxWidth()) {
                Text(if(student) "Open student registration" else "Open teacher registration")
            }
            Text("Opens krishansir.online in your browser. Return to the app after registration.",
                style=MaterialTheme.typography.labelSmall)
            if(failed) Text("The website could not be opened.",color=MaterialTheme.colorScheme.error)
        }
    }
}
