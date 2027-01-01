package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.*
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.createStudentPilotConfig
import online.krishansir.shared.ksolText

/** Prominent bilingual entry button for Forgot password / account recovery. */
@Composable
internal fun AccountRecoveryEntry(
    openSupport: (() -> Unit)?,
    enabled: Boolean = true,
    onOpen: () -> Unit = {}
) {
    var open by remember { mutableStateOf(false) }
    TextButton(enabled = enabled, onClick = { onOpen(); open = true }) {
        Text(ksolText("Forgot password?", "पासवर्ड भूल गए?"))
    }
    if (open) {
        AccountRecoveryDialog(
            close = { open = false },
            openSupport = openSupport?.let { action -> { open = false; action() } }
        )
    }
}

internal enum class RecoverySendResult {
    Sent,
    InvalidEmail,
    SyntheticMobileAlias,
    RateLimited,
    Unavailable
}

internal enum class RecoveryResetResult {
    Confirmed,
    InvalidInput,
    RateLimited,
    Unconfirmed,
    Unavailable
}

/** Public publishable key only. Server owns OTP expiry, limits and account eligibility. */
internal class NativeEmailRecoveryClient(
    private val config: MobileAuthConfig,
    engine: HttpClientEngine? = null
) {
    private val http = if (engine != null) HttpClient(engine) {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) {
            requestTimeoutMillis = 15000
            connectTimeoutMillis = 10000
            socketTimeoutMillis = 15000
        }
    } else HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) {
            requestTimeoutMillis = 15000
            connectTimeoutMillis = 10000
            socketTimeoutMillis = 15000
        }
    }

    suspend fun sendOtp(email: String): RecoverySendResult {
        val normalized = email.trim().lowercase()
        if (StudentLoginContract.isSyntheticEmail(normalized) ||
            StudentLoginContract.normalizeIndianMobileOrNull(normalized) != null
        ) {
            return RecoverySendResult.SyntheticMobileAlias
        }
        if (!StudentLoginContract.isRecoverableEmail(normalized)) {
            return RecoverySendResult.InvalidEmail
        }
        return try {
            val response = http.post(config.projectUrl + "/functions/v1/ksol-student-email") {
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("kind", "recovery")
                    put("email", normalized)
                    put("op", "send")
                }.toString())
            }
            if (response.status.value == 429) return RecoverySendResult.RateLimited
            if (!response.status.isSuccess()) return RecoverySendResult.Unavailable
            val body = response.bodyAsText()
            if (body.length > 16384) return RecoverySendResult.Unavailable
            val ok = Json.parseToJsonElement(body).jsonObject["ok"] == JsonPrimitive(true)
            if (ok) RecoverySendResult.Sent else RecoverySendResult.Unavailable
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            RecoverySendResult.Unavailable
        }
    }

    suspend fun verifyAndReset(email: String, code: String, newPassword: String): RecoveryResetResult {
        val normalized = email.trim().lowercase()
        val digits = code.filter { it in '0'..'9' }
        if (!StudentLoginContract.isRecoverableEmail(normalized) ||
            digits.length != 6 ||
            !StudentPasswordPolicy.isAcceptable(newPassword)
        ) {
            return RecoveryResetResult.InvalidInput
        }
        return try {
            val response = http.post(config.projectUrl + "/functions/v1/ksol-student-email") {
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("kind", "recovery")
                    put("email", normalized)
                    put("op", "check")
                    put("code", digits)
                    put("password", newPassword)
                }.toString())
            }
            if (response.status.value == 429) return RecoveryResetResult.RateLimited
            if (!response.status.isSuccess()) return RecoveryResetResult.Unavailable
            val body = response.bodyAsText()
            if (body.length > 16384) return RecoveryResetResult.Unavailable
            val ok = Json.parseToJsonElement(body).jsonObject["ok"] == JsonPrimitive(true)
            if (ok) RecoveryResetResult.Confirmed else RecoveryResetResult.Unconfirmed
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            RecoveryResetResult.Unavailable
        }
    }

    /** Backwards-compatible convenience wrapper. */
    suspend fun request(email: String, code: String? = null, password: String? = null): Boolean =
        if (code == null) sendOtp(email) == RecoverySendResult.Sent
        else verifyAndReset(email, code, password.orEmpty()) == RecoveryResetResult.Confirmed

    fun close() = http.close()
}

@Composable
internal fun AccountRecoveryDialog(
    close: () -> Unit,
    openSupport: (() -> Unit)?,
    clientFactory: ((MobileAuthConfig) -> NativeEmailRecoveryClient)? = null
) {
    var issue by remember { mutableStateOf("password") }
    var emailAppError by remember { mutableStateOf(false) }
    val uri = LocalUriHandler.current
    val config = remember { createStudentPilotConfig() }

    val issues = listOf(
        "password" to ksolText("Forgot password (OTP)", "पासवर्ड भूल गए (OTP)"),
        "google" to ksolText("Google login", "Google लॉगिन"),
        "mobile" to ksolText("Mobile / email", "मोबाइल / ईमेल"),
        "approval" to ksolText("Approval / access", "अनुमोदन / पहुँच")
    )

    Dialog(
        onDismissRequest = close,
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
                            ksolText("ACCOUNT RECOVERY", "खाता पुनर्प्राप्ति"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            ksolText("Reset password or get help", "पासवर्ड बदलें या सहायता लें"),
                            style = MaterialTheme.typography.titleLarge
                        )
                    }
                    TextButton(onClick = close) { Text(ksolText("Close", "बंद करें")) }
                }

                // Compact selector chips instead of cramped radio list
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(KsolSpace.xs)
                ) {
                    issues.take(2).forEach { (id, label) ->
                        FilterChip(
                            selected = issue == id,
                            onClick = { issue = id; emailAppError = false },
                            label = { Text(label, maxLines = 1) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(KsolSpace.xs)
                ) {
                    issues.drop(2).forEach { (id, label) ->
                        FilterChip(
                            selected = issue == id,
                            onClick = { issue = id; emailAppError = false },
                            label = { Text(label, maxLines = 1) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                HorizontalDivider()

                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                ) {
                    if (issue == "password") {
                        if (config != null) {
                            NativeEmailRecoveryForm(config, close, clientFactory)
                        } else {
                            Text(
                                ksolText(
                                    "Email OTP recovery is not enabled in this disconnected build. Contact KSOL support below.",
                                    "इस ऑफ़लाइन बिल्ड में ईमेल OTP रिकवरी सक्रिय नहीं है। नीचे दिए गए KSOL सहायता से संपर्क करें।"
                                ),
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    } else {
                        val advice = when (issue) {
                            "google" -> ksolText(
                                "Recover your Google account using Google's official recovery flow. KSOL cannot view or reset a Google password.",
                                "Google के आधिकारिक रिकवरी माध्यम से Google खाता पुनर्प्राप्त करें। KSOL Google पासवर्ड नहीं देख या बदल सकता।"
                            )
                            "mobile" -> ksolText(
                                "Use your original registered email or mobile number if available. Mobile-only accounts do not support email OTP recovery; contact KSOL support for verified assistance.",
                                "उपलब्ध होने पर मूल पंजीकृत ईमेल या मोबाइल नंबर का प्रयोग करें। केवल मोबाइल वाले खातों पर ईमेल OTP नहीं आता; सत्यापित सहायता के लिए KSOL सहायता से संपर्क करें।"
                            )
                            else -> ksolText(
                                "New student registrations require Admin approval before sign-in. Support can review account access after identity verification. This screen never reveals whether an account exists.",
                                "नए विद्यार्थी पंजीकरण के लिए लॉगिन से पहले एडमिन स्वीकृति आवश्यक है। पहचान सत्यापन के बाद सहायता केंद्र खाता पहुँच की समीक्षा करता है।"
                            )
                        }
                        Text(advice, style = MaterialTheme.typography.bodyMedium)
                    }

                    HorizontalDivider()
                    OutlinedCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                ksolText("Need support?", "सहायता चाहिए?"),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                ksolText(
                                    "Never share passwords, OTPs, identity documents or children's private details. Under 18? Ask a parent or guardian to help.",
                                    "पासवर्ड, OTP, पहचान दस्तावेज या बच्चों की निजी जानकारी न भेजें। 18 वर्ष से कम आयु होने पर अभिभावक की सहायता लें।"
                                ),
                                style = MaterialTheme.typography.bodySmall
                            )
                            SelectionContainer {
                                Text("krishansir.online@gmail.com", style = MaterialTheme.typography.bodyMedium)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                TextButton(onClick = {
                                    val subject = when (issue) {
                                        "google" -> "Google%20login%20help"
                                        "mobile" -> "Account%20contact%20correction"
                                        "approval" -> "Account%20access%20help"
                                        else -> "Password%20recovery%20help"
                                    }
                                    emailAppError = runCatching {
                                        uri.openUri("mailto:krishansir.online@gmail.com?subject=$subject")
                                    }.isFailure
                                }) {
                                    Text(ksolText("Email support", "सहायता ईमेल"))
                                }
                                if (openSupport != null) {
                                    TextButton(onClick = openSupport) {
                                        Text(ksolText("Help centre", "सहायता केंद्र"))
                                    }
                                }
                            }
                            if (emailAppError) {
                                Text(
                                    ksolText("Email app unavailable. Copy the address above.", "ईमेल ऐप उपलब्ध नहीं है। ऊपर दिया पता कॉपी करें।"),
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun NativeEmailRecoveryForm(
    config: MobileAuthConfig,
    close: () -> Unit,
    clientFactory: ((MobileAuthConfig) -> NativeEmailRecoveryClient)? = null
) {
    val client = remember(config) { clientFactory?.invoke(config) ?: NativeEmailRecoveryClient(config) }
    DisposableEffect(client) { onDispose { client.close() } }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    var email by remember { mutableStateOf("") }
    var requested by remember { mutableStateOf(false) }
    var cooldownSeconds by remember { mutableStateOf(0) }
    var code by remember { mutableStateOf("") }
    // Never persist passwords or OTP in rememberSaveable.
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var showConfirmation by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var complete by remember { mutableStateOf(false) }
    var sendStatus by remember { mutableStateOf<RecoverySendResult?>(null) }
    var resetStatus by remember { mutableStateOf<RecoveryResetResult?>(null) }

    val address = email.trim().lowercase()
    val isMobileOrSynthetic = StudentLoginContract.isSyntheticEmail(address) ||
        StudentLoginContract.normalizeIndianMobileOrNull(address) != null
    val emailValid = StudentLoginContract.isRecoverableEmail(address)
    val passwordValid = StudentPasswordPolicy.isAcceptable(password) && password == confirmation

    LaunchedEffect(cooldownSeconds) {
        if (cooldownSeconds > 0) {
            delay(1000L)
            cooldownSeconds -= 1
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            code = ""
            password = ""
            confirmation = ""
        }
    }

    if (complete) {
        Surface(
            color = MaterialTheme.colorScheme.tertiaryContainer,
            contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                Text(
                    ksolText("Password reset confirmed", "पासवर्ड बदल दिया गया है"),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    ksolText(
                        "You can now sign in with your registered email and new password.",
                        "अब अपने पंजीकृत ईमेल और नए पासवर्ड से लॉगिन करें।"
                    ),
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }
        Button(onClick = close, modifier = Modifier.fillMaxWidth()) {
            Text(ksolText("Back to login", "लॉगिन पर लौटें"))
        }
        return
    }

    Text(
        ksolText(
            "Enter your verified registered email to receive a 6-digit OTP and set a new password directly inside the app. Do not create a duplicate account.",
            "ऐप में ही 6 अंकों का OTP प्राप्त करने और नया पासवर्ड सेट करने के लिए अपना सत्यापित पंजीकृत ईमेल दर्ज करें। डुप्लीकेट खाता न बनाएँ।"
        ),
        style = MaterialTheme.typography.bodySmall
    )

    OutlinedTextField(
        value = email,
        onValueChange = { email = it.take(254); sendStatus = null },
        enabled = !busy && !requested,
        singleLine = true,
        isError = email.isNotBlank() && !emailValid,
        label = { Text(ksolText("Registered email", "पंजीकृत ईमेल")) },
        supportingText = if (isMobileOrSynthetic) {
            {
                Text(
                    ksolText(
                        "Email OTP cannot be sent to mobile-only accounts. Use support below for verified recovery.",
                        "केवल मोबाइल वाले खातों पर ईमेल OTP नहीं भेजा जा सकता। सत्यापित सहायता के लिए नीचे संपर्क करें।"
                    )
                )
            }
        } else null,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done),
        modifier = Modifier.fillMaxWidth()
    )

    val sendLabel = when {
        busy && !requested -> ksolText("Sending OTP…", "OTP भेजा जा रहा है…")
        requested && cooldownSeconds > 0 -> ksolText("Resend OTP in ${cooldownSeconds}s", "${cooldownSeconds} सेकंड में पुनः भेजें")
        requested -> ksolText("Resend email OTP", "OTP दोबारा भेजें")
        else -> ksolText("Send email OTP", "ईमेल OTP भेजें")
    }

    OutlinedButton(
        enabled = !busy && emailValid && cooldownSeconds == 0,
        onClick = {
            busy = true
            sendStatus = null
            resetStatus = null
            focus.clearFocus()
            scope.launch {
                try {
                    val outcome = client.sendOtp(address)
                    sendStatus = outcome
                    if (outcome == RecoverySendResult.Sent) {
                        requested = true
                        cooldownSeconds = 60
                    }
                } finally {
                    busy = false
                }
            }
        },
        modifier = Modifier.fillMaxWidth()
    ) { Text(sendLabel) }

    if (requested) {
        TextButton(
            enabled = !busy,
            onClick = {
                requested = false
                cooldownSeconds = 0
                code = ""
                password = ""
                confirmation = ""
                showPassword = false
                showConfirmation = false
                sendStatus = null
                resetStatus = null
            }
        ) { Text(ksolText("Change email", "ईमेल बदलें")) }

        OutlinedTextField(
            value = code,
            onValueChange = { code = it.filter { ch -> ch in '0'..'9' }.take(6); resetStatus = null },
            enabled = !busy,
            singleLine = true,
            label = { Text(ksolText("6-digit email OTP", "6 अंकों का ईमेल OTP")) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); resetStatus = null },
            enabled = !busy,
            singleLine = true,
            label = { Text(ksolText("New password", "नया पासवर्ड")) },
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            trailingIcon = {
                TextButton(enabled = !busy, onClick = { showPassword = !showPassword }) {
                    Text(if (showPassword) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                }
            },
            isError = password.isNotEmpty() && !StudentPasswordPolicy.isAcceptable(password),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = confirmation,
            onValueChange = { confirmation = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); resetStatus = null },
            enabled = !busy,
            singleLine = true,
            label = { Text(ksolText("Confirm new password", "नया पासवर्ड दोबारा लिखें")) },
            visualTransformation = if (showConfirmation) VisualTransformation.None else PasswordVisualTransformation(),
            trailingIcon = {
                TextButton(enabled = !busy, onClick = { showConfirmation = !showConfirmation }) {
                    Text(if (showConfirmation) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                }
            },
            isError = confirmation.isNotEmpty() && confirmation != password,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = {
                if (!busy && code.length == 6 && passwordValid) {
                    focus.clearFocus()
                }
            }),
            modifier = Modifier.fillMaxWidth()
        )
        PasswordRequirementsSummary(password, confirmation)
        Button(
            enabled = !busy && code.length == 6 && passwordValid,
            onClick = {
                busy = true
                resetStatus = null
                showPassword = false
                showConfirmation = false
                focus.clearFocus()
                val submittedCode = code
                val submittedPassword = password
                scope.launch {
                    try {
                        val outcome = client.verifyAndReset(address, submittedCode, submittedPassword)
                        resetStatus = outcome
                        if (outcome == RecoveryResetResult.Confirmed) {
                            complete = true
                            code = ""
                            password = ""
                            confirmation = ""
                        } else if (outcome == RecoveryResetResult.Unconfirmed) {
                            password = ""
                            confirmation = ""
                        }
                    } finally {
                        busy = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                if (busy) ksolText("Verifying…", "सत्यापित हो रहा है…")
                else ksolText("Verify OTP & reset password", "OTP सत्यापित कर पासवर्ड बदलें")
            )
        }
    }

    if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())

    sendStatus?.let { status ->
        val msg = when (status) {
            RecoverySendResult.Sent -> ksolText(
                "If eligible, a 6-digit OTP has been sent. Check your inbox and spam folder. Delivery is not guaranteed.",
                "पात्र खाते पर 6 अंकों का OTP भेजा जाएगा। इनबॉक्स और स्पैम फ़ोल्डर देखें।"
            )
            RecoverySendResult.RateLimited -> ksolText(
                "Too many OTP requests. Please wait a few minutes before retrying.",
                "बहुत अधिक OTP अनुरोध। कृपया कुछ मिनट बाद पुनः प्रयास करें।"
            )
            RecoverySendResult.SyntheticMobileAlias, RecoverySendResult.InvalidEmail -> ksolText(
                "Enter a valid registered email address (mobile-only accounts cannot receive email OTP).",
                "कृपया वैध पंजीकृत ईमेल दर्ज करें (केवल मोबाइल खातों पर ईमेल OTP नहीं आता)।"
            )
            RecoverySendResult.Unavailable -> ksolText(
                "OTP service is temporarily unavailable. Check your internet and try again.",
                "OTP सेवा अस्थायी रूप से उपलब्ध नहीं है। इंटरनेट जाँचकर पुनः प्रयास करें।"
            )
        }
        val color = if (status == RecoverySendResult.Sent) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error
        Text(msg, style = MaterialTheme.typography.bodySmall, color = color)
    }

    resetStatus?.let { status ->
        val msg = when (status) {
            RecoveryResetResult.Confirmed -> ""
            RecoveryResetResult.RateLimited -> ksolText(
                "Too many verification attempts. Wait a few minutes before retrying.",
                "बहुत अधिक सत्यापन प्रयास। कृपया कुछ मिनट बाद पुनः प्रयास करें।"
            )
            RecoveryResetResult.InvalidInput -> ksolText(
                "Enter the 6-digit OTP and a matching password that meets all requirements.",
                "कृपया 6 अंकों का OTP और सभी नियमों वाला समान पासवर्ड दर्ज करें।"
            )
            RecoveryResetResult.Unconfirmed -> ksolText(
                "Code could not be verified or expired. Double-check the OTP or request a new code.",
                "OTP सत्यापित नहीं हुआ या समय समाप्त हो गया। कोड जाँचें या नया कोड भेजें।"
            )
            RecoveryResetResult.Unavailable -> ksolText(
                "Could not confirm password reset right now. Check your internet and retry.",
                "अभी पासवर्ड रीसेट की पुष्टि नहीं हुई। इंटरनेट जाँचकर पुनः प्रयास करें।"
            )
        }
        if (msg.isNotEmpty()) {
            Text(msg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
internal fun PasswordRequirementsSummary(password: String, confirmation: String) {
    val rules = listOf(
        StudentPasswordPolicy.hasMinLength(password) to ksolText("8+ characters", "8+ अक्षर"),
        (StudentPasswordPolicy.hasLetter(password) && StudentPasswordPolicy.hasDigit(password)) to ksolText("Letter & digit", "अक्षर और अंक"),
        StudentPasswordPolicy.withinByteLimit(password) to ksolText("Max 72 bytes", "अधिकतम 72 बाइट"),
        (confirmation.isNotEmpty() && password == confirmation) to ksolText("Matches confirmation", "दोनों पासवर्ड समान")
    )
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        rules.forEach { (ok, label) ->
            val mark = if (ok) "✓" else "○"
            val color = if (ok) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
            Text("$mark $label", style = MaterialTheme.typography.labelSmall, color = color)
        }
    }
}
