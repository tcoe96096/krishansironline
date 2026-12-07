package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun LoginScreen(student: Boolean) {
    var identifier by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(if (student) "Student login" else "Teacher login", style = MaterialTheme.typography.titleLarge)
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
        Button(onClick = {}, enabled = false, modifier = Modifier.fillMaxWidth()) {
            Text(if (student) "Sign in with password" else "Teacher sign in")
        }
        OutlinedButton(onClick = {}, enabled = false, modifier = Modifier.fillMaxWidth()) { Text("Continue with Google") }
        Text("Development preview: passwords and Google credentials are not collected. Live login is not enabled.",
            style = MaterialTheme.typography.bodySmall)
    }
}
