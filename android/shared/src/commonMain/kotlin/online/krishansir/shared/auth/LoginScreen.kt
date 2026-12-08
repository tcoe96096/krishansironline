package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import online.krishansir.shared.KsolSpace
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun LoginScreen(student: Boolean, controller: StudentSessionController? = null, browser: GoogleBrowserHandoff? = null) {
    var identifier by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    OutlinedCard(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface)) {
      Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.md)) {
        Text("SECURE ACCOUNT", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
        Text(if (student) "Student login" else "Teacher login", style = MaterialTheme.typography.titleLarge)
        if (student && controller != null) {
            BoundStudentLogin(controller,browser)
        } else {
            Text("Use your existing KSOL account once secure authentication is enabled.")
            if (student) {
                OutlinedTextField(value = identifier, onValueChange = { identifier = it; message = "" },
                    label = { Text("Email or mobile number") }, singleLine = true,
                    modifier = Modifier.fillMaxWidth())
                OutlinedButton(onClick = {
                    message = runCatching { StudentLoginContract.emailFor(identifier) }
                        .fold({ "Identifier format is valid. No login request was sent." },
                            { it.message ?: "Invalid identifier." })
                }, enabled = identifier.isNotBlank(), modifier = Modifier.fillMaxWidth()) { Text("Check format") }
                if (message.isNotEmpty()) Text(message, style = MaterialTheme.typography.bodySmall)
            }
            Text("Live authentication is not enabled in this development build.",
                style = MaterialTheme.typography.bodySmall)
        }
        if (browser == null || controller == null || !student) {
            Text("Native Google sign-in is not enabled yet.", style = MaterialTheme.typography.bodySmall)
            if (student) {
                val website = LocalUriHandler.current
                var failed by remember { mutableStateOf(false) }
                OutlinedButton(onClick = {
                    failed = runCatching { website.openUri("https://krishansir.online/student-dashboard/") }.isFailure
                }, modifier = Modifier.fillMaxWidth()) { Text("Google login on KSOL website ↗") }
                Text("Website login opens in your browser and does not sign in the native app.", style = MaterialTheme.typography.labelSmall)
                if (failed) Text("Could not open the official website.", color = MaterialTheme.colorScheme.error)
            }
        }
      }
    }
}

@Composable
private fun BoundStudentLogin(controller: StudentSessionController, browser: GoogleBrowserHandoff?) {
    val state by controller.state.collectAsState()
    val scope = rememberCoroutineScope()
    var identifier by remember { mutableStateOf("") }
    // Never use rememberSaveable or a persistent store for credentials.
    var password by remember { mutableStateOf("") }
    var submitting by remember { mutableStateOf(false) }
    var logoutWarning by remember { mutableStateOf(false) }
    val busy = submitting || state == StudentSessionState.Busy
    LaunchedEffect(state, controller) {
        if (state == StudentSessionState.SignedIn) {
            identifier = ""
            password = ""
            while (controller.hasUnexpiredSession()) { delay(1000L) }
        }
    }
    if (state == StudentSessionState.SignedIn) {
        Surface(color = MaterialTheme.colorScheme.tertiaryContainer, contentColor = MaterialTheme.colorScheme.onTertiaryContainer, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
            Text("Student account verified", modifier = Modifier.padding(KsolSpace.md), style = MaterialTheme.typography.titleMedium)
        }
        Text("Use the available learning modules from your dashboard.", style = MaterialTheme.typography.bodyMedium)
        OutlinedButton(
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                submitting = true
                scope.launch {
                    try { logoutWarning = !controller.signOut() }
                    finally { submitting = false }
                }
            }
        ) { Text("Sign out") }
    } else {
        OutlinedTextField(value = identifier, onValueChange = { identifier = it },
            label = { Text("Email or mobile number") }, enabled = !busy, singleLine = true,
            modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = password, onValueChange = { password = it },
            label = { Text("Password") }, enabled = !busy, singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            modifier = Modifier.fillMaxWidth())
        Button(
            enabled = !busy && identifier.isNotBlank() && password.isNotEmpty(),
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                submitting = true
                logoutWarning = false
                val submittedIdentifier = identifier
                val submittedPassword = password
                password = ""
                scope.launch {
                    try { controller.signIn(submittedIdentifier, submittedPassword) }
                    finally { submitting = false }
                }
            }
        ) { Text(if (busy) "Please wait" else "Sign in") }
        val recoveryUri = LocalUriHandler.current
        var recoveryError by remember { mutableStateOf(false) }
        TextButton(enabled = !busy, onClick = {
            password = ""
            recoveryError = runCatching { recoveryUri.openUri("https://krishansir.online/student-dashboard/") }.isFailure
        }) { Text("Account recovery / help on website") }
        if(recoveryError) Text("Unable to open the official website.", color = MaterialTheme.colorScheme.error)
        if(browser != null) OutlinedButton(
            enabled = !busy, modifier = Modifier.fillMaxWidth(),
            onClick = {
                submitting = true
                password = ""
                scope.launch {
                    try { controller.signInWithBrowser(browser) }
                    finally { submitting = false }
                }
            }
        ) { Text("Continue with Google") }
        val notice = when (state) {
            StudentSessionState.InvalidInput -> "Check your login details."
            StudentSessionState.Rejected -> "Sign-in denied. Check your details or contact KSOL support."
            StudentSessionState.Unavailable -> "Sign-in is unavailable. Try again."
            else -> ""
        }
        if (notice.isNotEmpty()) Text(notice, color = MaterialTheme.colorScheme.error)
        if (state == StudentSessionState.Unavailable && !logoutWarning) {
            TextButton(enabled = !busy, onClick = {
                submitting = true
                password = ""
                scope.launch {
                    try { controller.restoreStoredSession() }
                    finally { submitting = false }
                }
            }) { Text("Retry secure session restore") }
        }
        if (logoutWarning) {
            Text("Local access is blocked. Secure storage clearance or server sign-out could not be confirmed.")
            OutlinedButton(enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = {
                submitting = true
                scope.launch {
                    try { logoutWarning = !controller.signOut() }
                    finally { submitting = false }
                }
            }) { Text("Retry local cleanup") }
        }
    }
}
