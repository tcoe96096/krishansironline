package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText

/**
 * In-app bilingual Change Password dialog for signed-in students.
 * Requires current password re-authentication via Supabase Auth before updating.
 * Never persists passwords in rememberSaveable or disk storage.
 */
@Composable
internal fun NativeChangePasswordDialog(
    controller: StudentSessionController,
    owner: String,
    close: () -> Unit
) {
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var showCurrent by remember { mutableStateOf(false) }
    var showNew by remember { mutableStateOf(false) }
    var showConfirm by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var checkingAccount by remember { mutableStateOf(true) }
    var summary by remember { mutableStateOf<StudentAuthClient.AccountSummary?>(null) }
    var result by remember { mutableStateOf<ChangePasswordResult?>(null) }

    LaunchedEffect(controller, owner) {
        checkingAccount = true
        summary = controller.accountSummary()
        checkingAccount = false
    }

    DisposableEffect(Unit) {
        onDispose {
            currentPassword = ""
            newPassword = ""
            confirmPassword = ""
        }
    }

    val passwordValid = StudentPasswordPolicy.isAcceptable(newPassword) && newPassword == confirmPassword
    val googleOnly = summary?.let { it.hasGoogleProvider && !it.hasEmailProvider } == true
    val canSubmit = !busy && !checkingAccount && !googleOnly &&
        currentPassword.isNotEmpty() && passwordValid && newPassword != currentPassword

    fun dismiss() {
        if (busy) return
        currentPassword = ""
        newPassword = ""
        confirmPassword = ""
        showCurrent = false
        showNew = false
        showConfirm = false
        focus.clearFocus()
        close()
    }

    Dialog(
        onDismissRequest = { dismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(
                Modifier.fillMaxSize().safeDrawingPadding().imePadding().padding(KsolSpace.md),
                verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
            ) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            ksolText("ACCOUNT SECURITY", "खाता सुरक्षा"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            ksolText("Change password", "पासवर्ड बदलें"),
                            style = MaterialTheme.typography.titleLarge
                        )
                    }
                    TextButton(enabled = !busy, onClick = { dismiss() }) {
                        Text(ksolText("Close", "बंद करें"))
                    }
                }

                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                ) {
                    if (checkingAccount) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                        Text(
                            ksolText("Checking account sign-in method…", "खाते की लॉगिन विधि जाँची जा रही है…"),
                            style = MaterialTheme.typography.bodySmall
                        )
                    } else if (googleOnly) {
                        Surface(
                            color = MaterialTheme.colorScheme.secondaryContainer,
                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                            shape = MaterialTheme.shapes.medium,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                ksolText(
                                    "This account signs in with Google. KSOL does not store a password for Google-only accounts. Manage your password in your Google Account settings.",
                                    "यह खाता Google से लॉगिन करता है। केवल Google खातों का पासवर्ड KSOL में सुरक्षित नहीं होता। अपना पासवर्ड Google खाते की सेटिंग्स से बदलें।"
                                ),
                                modifier = Modifier.padding(KsolSpace.md),
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    } else if (result == ChangePasswordResult.Updated) {
                        Surface(
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                            shape = MaterialTheme.shapes.medium,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                Text(
                                    ksolText("Password updated", "पासवर्ड सफलतापूर्वक बदल गया"),
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    ksolText(
                                        "Use your new password the next time you sign in on the app or website.",
                                        "अगली बार ऐप या वेबसाइट पर लॉगिन करने के लिए अपने नए पासवर्ड का प्रयोग करें।"
                                    ),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                            }
                        }
                        Button(onClick = { dismiss() }, modifier = Modifier.fillMaxWidth()) {
                            Text(ksolText("Done", "पूर्ण"))
                        }
                    } else {
                        Text(
                            ksolText(
                                "Confirm your current password to set a new password for both the KSOL app and website.",
                                "KSOL ऐप और वेबसाइट दोनों के लिए नया पासवर्ड सेट करने हेतु अपना वर्तमान पासवर्ड सत्यापित करें।"
                            ),
                            style = MaterialTheme.typography.bodySmall
                        )
                        OutlinedTextField(
                            value = currentPassword,
                            onValueChange = { currentPassword = it.take(4096); result = null },
                            label = { Text(ksolText("Current password", "वर्तमान पासवर्ड")) },
                            enabled = !busy,
                            singleLine = true,
                            visualTransformation = if (showCurrent) VisualTransformation.None else PasswordVisualTransformation(),
                            trailingIcon = {
                                TextButton(enabled = !busy, onClick = { showCurrent = !showCurrent }) {
                                    Text(if (showCurrent) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                                }
                            },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = newPassword,
                            onValueChange = { newPassword = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); result = null },
                            label = { Text(ksolText("New password", "नया पासवर्ड")) },
                            enabled = !busy,
                            singleLine = true,
                            visualTransformation = if (showNew) VisualTransformation.None else PasswordVisualTransformation(),
                            trailingIcon = {
                                TextButton(enabled = !busy, onClick = { showNew = !showNew }) {
                                    Text(if (showNew) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                                }
                            },
                            isError = newPassword.isNotEmpty() && (!StudentPasswordPolicy.isAcceptable(newPassword) || newPassword == currentPassword),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = confirmPassword,
                            onValueChange = { confirmPassword = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); result = null },
                            label = { Text(ksolText("Confirm new password", "नया पासवर्ड दोबारा लिखें")) },
                            enabled = !busy,
                            singleLine = true,
                            visualTransformation = if (showConfirm) VisualTransformation.None else PasswordVisualTransformation(),
                            trailingIcon = {
                                TextButton(enabled = !busy, onClick = { showConfirm = !showConfirm }) {
                                    Text(if (showConfirm) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                                }
                            },
                            isError = confirmPassword.isNotEmpty() && confirmPassword != newPassword,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (newPassword.isNotEmpty() && newPassword == currentPassword) {
                            Text(
                                ksolText("New password must be different from your current password.", "नया पासवर्ड वर्तमान पासवर्ड से अलग होना चाहिए।"),
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        PasswordRequirementsSummary(newPassword, confirmPassword)
                        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                        result?.let { status ->
                            val msg = when (status) {
                                ChangePasswordResult.Updated -> ""
                                ChangePasswordResult.WrongCurrentPassword -> ksolText(
                                    "Current password is incorrect. Please try again.",
                                    "वर्तमान पासवर्ड गलत है। कृपया पुनः प्रयास करें।"
                                )
                                ChangePasswordResult.SameAsCurrent -> ksolText(
                                    "Choose a new password different from your current password.",
                                    "कृपया वर्तमान पासवर्ड से अलग नया पासवर्ड चुनें।"
                                )
                                ChangePasswordResult.GoogleManagedAccount -> ksolText(
                                    "This account is managed by Google. Change your password in Google Account settings.",
                                    "यह खाता Google द्वारा प्रबंधित है। पासवर्ड Google खाता सेटिंग्स में बदलें।"
                                )
                                ChangePasswordResult.SessionExpired -> ksolText(
                                    "Your session expired. Please sign in again.",
                                    "आपका सत्र समाप्त हो गया है। कृपया फिर से लॉगिन करें।"
                                )
                                ChangePasswordResult.RateLimited -> ksolText(
                                    "Too many attempts. Please wait a few minutes and retry.",
                                    "बहुत अधिक प्रयास। कृपया कुछ मिनट बाद पुनः प्रयास करें।"
                                )
                                ChangePasswordResult.InvalidInput -> ksolText(
                                    "Check all password requirements and try again.",
                                    "सभी पासवर्ड नियम जाँचकर पुनः प्रयास करें।"
                                )
                                ChangePasswordResult.Unavailable -> ksolText(
                                    "Could not update password right now. Check your internet and try again.",
                                    "अभी पासवर्ड अपडेट नहीं हो सका। इंटरनेट जाँचकर पुनः प्रयास करें।"
                                )
                            }
                            if (msg.isNotEmpty()) {
                                Text(msg, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        Button(
                            enabled = canSubmit,
                            onClick = {
                                busy = true
                                result = null
                                showCurrent = false
                                showNew = false
                                showConfirm = false
                                focus.clearFocus()
                                val enteredCurrent = currentPassword
                                val enteredNew = newPassword
                                scope.launch {
                                    try {
                                        if (controller.verifiedSession()?.userId != owner) {
                                            result = ChangePasswordResult.SessionExpired
                                        } else {
                                            val outcome = controller.changePassword(enteredCurrent, enteredNew)
                                            result = outcome
                                            if (outcome == ChangePasswordResult.Updated) {
                                                currentPassword = ""
                                                newPassword = ""
                                                confirmPassword = ""
                                            }
                                        }
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (busy) ksolText("Updating…", "अपडेट हो रहा है…") else ksolText("Update password", "पासवर्ड अपडेट करें"))
                        }
                    }
                }
            }
        }
    }
}
