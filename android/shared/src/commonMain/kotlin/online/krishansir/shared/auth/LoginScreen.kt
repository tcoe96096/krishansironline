package online.krishansir.shared.auth

import online.krishansir.shared.ksolText

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import online.krishansir.shared.KsolSpace
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun LoginScreen(
    student: Boolean,
    controller: StudentSessionController? = null,
    browser: GoogleBrowserHandoff? = null,
    openSupport: (() -> Unit)? = null,
    onRegister: (() -> Unit)? = null
) {
    OutlinedCard(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface)) {
      Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.md)) {
        Text(ksolText("SECURE ACCOUNT", "सुरक्षित खाता"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
        Text(if (student) ksolText("Student login","विद्यार्थी लॉगिन") else ksolText("Teacher login","शिक्षक लॉगिन"), style = MaterialTheme.typography.titleLarge)
        if (student && controller != null) {
            BoundStudentLogin(controller, browser, openSupport, onRegister)
        } else {
            Text(ksolText("Sign in with your existing KSOL account on the official website. Native sign-in is not enabled for this build.", "आधिकारिक वेबसाइट पर अपने मौजूदा KSOL खाते से लॉगिन करें। इस बिल्ड में Native लॉगिन सक्रिय नहीं है।"), style = MaterialTheme.typography.bodyMedium)
        }
        if (student && controller == null) AccountRecoveryEntry(openSupport)
        if (controller == null || !student) {
            Text(ksolText("Native Google sign-in is not enabled yet.", "Native Google लॉगिन अभी सक्रिय नहीं है।"), style = MaterialTheme.typography.bodySmall)
            if (student) {
                val website = LocalUriHandler.current
                var failed by remember { mutableStateOf(false) }
                Button(onClick = {
                    failed = runCatching { website.openUri("https://krishansir.online/student-dashboard/") }.isFailure
                }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Sign in on KSOL website ↗", "KSOL वेबसाइट पर लॉगिन ↗")) }
                Text(ksolText("Use your existing account or Google login on the website.", "वेबसाइट पर मौजूदा खाते या Google से लॉगिन करें।"), style = MaterialTheme.typography.bodySmall)
                Text(ksolText("Website login opens in your browser and does not sign in the native app.", "वेबसाइट का लॉगिन ब्राउज़र में होगा, ऐप में नहीं।"), style = MaterialTheme.typography.labelSmall)
                if (failed) Text(ksolText("Could not open the official website.", "आधिकारिक वेबसाइट नहीं खुल सकी।"), color = MaterialTheme.colorScheme.error)
            }
        }
      }
    }
}

@Composable
private fun BoundStudentLogin(
    controller: StudentSessionController,
    browser: GoogleBrowserHandoff?,
    openSupport: (() -> Unit)?,
    onRegister: (() -> Unit)?
) {
    val state by controller.state.collectAsState()
    val scope = rememberCoroutineScope()
    var identifier by remember { mutableStateOf("") }
    // Never use rememberSaveable or a persistent store for credentials.
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    var submitting by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }
    var logoutWarning by remember { mutableStateOf(false) }
    val busy = submitting || state == StudentSessionState.Busy
    val validIdentifier = identifier.isNotBlank() &&
        runCatching { StudentLoginContract.emailFor(identifier) }.isSuccess
    val canSubmit = !busy && validIdentifier && password.isNotEmpty()
    fun submit() {
        if (!canSubmit || submitting) return
        submitting = true
        logoutWarning = false
        val submittedIdentifier = identifier
        val submittedPassword = password
        password = ""
        showPassword = false
        focus.clearFocus()
        scope.launch {
            try { controller.signIn(submittedIdentifier, submittedPassword) }
            finally { submitting = false }
        }
    }
    LaunchedEffect(state, controller) {
        if (state == StudentSessionState.SignedIn) {
            identifier = ""
            password = ""
            while (controller.hasUnexpiredSession()) { delay(1000L) }
        }
    }
    if (state == StudentSessionState.SignedIn) {
        Surface(color = MaterialTheme.colorScheme.tertiaryContainer, contentColor = MaterialTheme.colorScheme.onTertiaryContainer, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
            Text(ksolText("Student account verified", "विद्यार्थी खाता सत्यापित"), modifier = Modifier.padding(KsolSpace.md), style = MaterialTheme.typography.titleMedium)
        }
        Text(ksolText("Use the available learning modules from your dashboard.", "डैशबोर्ड से उपलब्ध अध्ययन सुविधाओं का प्रयोग करें।"), style = MaterialTheme.typography.bodyMedium)
        OutlinedButton(
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
            onClick = { confirmLogout = true }
        ) { Text(ksolText("Sign out", "लॉगआउट")) }
        if (confirmLogout) {
            AlertDialog(
                onDismissRequest = { confirmLogout = false },
                title = { Text(ksolText("Sign out?", "लॉगआउट करें?")) },
                text = { Text(ksolText("Your saved login session on this device will be cleared securely.", "इस डिवाइस पर आपका सुरक्षित लॉगिन सत्र साफ कर दिया जाएगा।")) },
                confirmButton = {
                    TextButton(enabled = !busy, onClick = {
                        confirmLogout = false
                        submitting = true
                        scope.launch {
                            try { logoutWarning = !controller.signOut() }
                            finally { submitting = false }
                        }
                    }) { Text(ksolText("Sign out", "लॉगआउट")) }
                },
                dismissButton = {
                    TextButton(onClick = { confirmLogout = false }) { Text(ksolText("Cancel", "रद्द करें")) }
                }
            )
        }
    } else {
        OutlinedTextField(value = identifier, onValueChange = { identifier = it },
            label = { Text(ksolText("Email or mobile number", "ईमेल या मोबाइल नंबर")) }, enabled = !busy, singleLine = true,
            isError = identifier.isNotBlank() && !validIdentifier,
            supportingText = if (identifier.isNotBlank() && !validIdentifier) {
                { Text(ksolText("Enter a valid email or 10-digit Indian mobile number.", "वैध ईमेल या 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।")) }
            } else null,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = password, onValueChange = { password = it },
            label = { Text(ksolText("Password", "पासवर्ड")) }, enabled = !busy, singleLine = true,
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            trailingIcon = {
                TextButton(enabled = !busy, onClick = { showPassword = !showPassword }) {
                    Text(if (showPassword) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                }
            },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { submit() }),
            modifier = Modifier.fillMaxWidth())
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        Button(
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth(),
            onClick = { submit() }
        ) { Text(if (busy) ksolText("Please wait…","कृपया प्रतीक्षा करें…") else ksolText("Sign in","लॉगिन करें")) }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            AccountRecoveryEntry(openSupport, enabled = !busy, onOpen = { password = ""; showPassword = false; focus.clearFocus() })
            if (onRegister != null) {
                TextButton(enabled = !busy, onClick = { password = ""; showPassword = false; focus.clearFocus(); onRegister() }) {
                    Text(ksolText("Create account", "नया खाता बनाएँ"))
                }
            }
        }
        if(browser != null) OutlinedButton(
            enabled = !busy, modifier = Modifier.fillMaxWidth(),
            onClick = {
                submitting = true
                password = ""
                showPassword = false
                focus.clearFocus()
                scope.launch {
                    try { controller.signInWithBrowser(browser) }
                    finally { submitting = false }
                }
            }
        ) { Text(ksolText("Continue with Google", "Google से आगे बढ़ें")) }
        val notice = when (state) {
            StudentSessionState.InvalidInput -> ksolText("Check your email or mobile number and password.", "अपने ईमेल/मोबाइल और पासवर्ड विवरण जाँचें।")
            StudentSessionState.Rejected -> ksolText("Sign-in denied. Check your details, confirm your account is approved, or contact KSOL support.", "लॉगिन अस्वीकृत। विवरण जाँचें, खाता स्वीकृति सुनिश्चित करें या KSOL सहायता से संपर्क करें।")
            StudentSessionState.RateLimited -> ksolText("Too many sign-in attempts. Please wait a few minutes and try again.", "बहुत अधिक लॉगिन प्रयास। कृपया कुछ मिनट बाद पुनः प्रयास करें।")
            StudentSessionState.Unavailable -> ksolText("Sign-in is temporarily unavailable. Check your internet and try again.", "लॉगिन अस्थायी रूप से उपलब्ध नहीं है। इंटरनेट जाँचकर पुनः प्रयास करें।")
            else -> ""
        }
        if (notice.isNotEmpty()) Text(notice, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        if ((state == StudentSessionState.Unavailable || state == StudentSessionState.RateLimited) && !logoutWarning) {
            TextButton(enabled = !busy, onClick = {
                submitting = true
                password = ""
                scope.launch {
                    try { controller.restoreStoredSession() }
                    finally { submitting = false }
                }
            }) { Text(ksolText("Retry secure session restore", "सुरक्षित सत्र पुनर्प्राप्ति का पुनः प्रयास")) }
        }
        if (logoutWarning) {
            Text(ksolText("Local access is blocked. Secure storage clearance or server sign-out could not be confirmed.", "स्थानीय पहुँच बंद है। सुरक्षित भंडारण साफ होने या सर्वर लॉगआउट की पुष्टि नहीं हुई।"), style = MaterialTheme.typography.bodySmall)
            OutlinedButton(enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = {
                submitting = true
                scope.launch {
                    try { logoutWarning = !controller.signOut() }
                    finally { submitting = false }
                }
            }) { Text(ksolText("Retry local cleanup", "स्थानीय डेटा सफाई का पुनः प्रयास")) }
        }
    }
}
