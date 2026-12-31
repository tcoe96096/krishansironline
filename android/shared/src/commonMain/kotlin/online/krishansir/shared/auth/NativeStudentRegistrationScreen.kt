package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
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
import kotlinx.coroutines.launch
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText

/**
 * Full in-app bilingual student registration using the existing KSOL signup schema
 * and handle_new_student_profile() trigger. Never stores passwords in rememberSaveable
 * or persistent storage, and never leaves a pending account signed in.
 */
@Composable
internal fun NativeStudentRegistrationDialog(
    client: NativeStudentRegistrationClient,
    close: () -> Unit,
    onSwitchToLogin: () -> Unit = close,
    onStartGoogleRegistration: (() -> Unit)? = null
) {
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val uriHandler = LocalUriHandler.current

    var step by remember { mutableStateOf(1) }
    var studentName by remember { mutableStateOf("") }
    var studentClass by remember { mutableStateOf("10") }
    var rollNo by remember { mutableStateOf("") }
    var schoolChoice by remember { mutableStateOf(DEFAULT_KSOL_SCHOOL) }
    var otherSchool by remember { mutableStateOf("") }

    var country by remember { mutableStateOf("India") }
    var state by remember { mutableStateOf("Haryana") }
    var district by remember { mutableStateOf("") }
    var areaType by remember { mutableStateOf("village") }
    var localityName by remember { mutableStateOf("") }
    var pinCode by remember { mutableStateOf("") }

    var identifier by remember { mutableStateOf("") }
    // Never use rememberSaveable for credentials.
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var showConfirmPassword by remember { mutableStateOf(false) }
    var acceptedTerms by remember { mutableStateOf(false) }

    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<NativeRegistrationResult?>(null) }
    var validationMessage by remember { mutableStateOf<String?>(null) }
    var linkError by remember { mutableStateOf(false) }

    val effectiveSchool = if (schoolChoice == "Other") otherSchool else schoolChoice
    val draft = NativeStudentRegistrationDraft(
        studentName = studentName,
        studentClass = studentClass,
        rollNo = rollNo,
        schoolName = effectiveSchool,
        country = country,
        state = state,
        district = district,
        areaType = areaType,
        localityName = localityName,
        pinCode = pinCode,
        identifier = identifier,
        password = password,
        confirmPassword = confirmPassword,
        acceptedTerms = acceptedTerms
    )

    fun dismiss() {
        if (busy) return
        password = ""
        confirmPassword = ""
        showPassword = false
        showConfirmPassword = false
        focus.clearFocus()
        close()
    }

    val invalidStep1Msg = ksolText(
        "Please enter your full name, valid class, roll number and school name.",
        "कृपया अपना पूरा नाम, कक्षा, रोल नंबर और विद्यालय का नाम भरें।"
    )
    val invalidStep2Msg = ksolText(
        "Please enter country, state, district (letters only), area type, locality name and optional 6-digit PIN.",
        "कृपया देश, राज्य, जिला (केवल अक्षर), क्षेत्र का प्रकार, गाँव/शहर का नाम और वैकल्पिक 6 अंकों का पिन दर्ज करें।"
    )
    val invalidStep3Msg = ksolText(
        "Enter a valid email or 10-digit Indian mobile, strong matching password, and accept terms.",
        "वैध ईमेल या 10 अंकों का भारतीय मोबाइल, समान मजबूत पासवर्ड दर्ज करें और नियम स्वीकार करें।"
    )

    fun submit() {
        if (busy) return
        validationMessage = null
        result = null
        if (!draft.step1Valid()) {
            step = 1
            validationMessage = invalidStep1Msg
            return
        }
        if (!draft.step2Valid()) {
            step = 2
            validationMessage = invalidStep2Msg
            return
        }
        if (!draft.step3Valid()) {
            step = 3
            validationMessage = invalidStep3Msg
            return
        }
        busy = true
        showPassword = false
        showConfirmPassword = false
        focus.clearFocus()
        val submitted = draft
        scope.launch {
            try {
                val outcome = client.register(submitted)
                result = outcome
                if (outcome == NativeRegistrationResult.SubmittedPendingApproval ||
                    outcome == NativeRegistrationResult.DuplicateAccount
                ) {
                    password = ""
                    confirmPassword = ""
                }
            } finally {
                busy = false
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            password = ""
            confirmPassword = ""
        }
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
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            ksolText("STUDENT REGISTRATION", "विद्यार्थी पंजीकरण"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            ksolText("Create student account", "नया विद्यार्थी खाता बनाएँ"),
                            style = MaterialTheme.typography.titleLarge
                        )
                    }
                    TextButton(enabled = !busy, onClick = { dismiss() }) {
                        Text(ksolText("Close", "बंद करें"))
                    }
                }

                if (result == NativeRegistrationResult.SubmittedPendingApproval) {
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(KsolSpace.md)
                    ) {
                        Surface(
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                            shape = MaterialTheme.shapes.medium,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                Text(
                                    ksolText("Registration submitted", "पंजीकरण सफलतापूर्वक जमा हुआ"),
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    ksolText(
                                        "Your KSOL student account has been created and is awaiting Admin approval. For security, you are not signed in yet. Once approved, sign in with your mobile number or email and password.",
                                        "आपका KSOL विद्यार्थी खाता बन गया है और एडमिन स्वीकृति के लिए लंबित है। सुरक्षा के लिए आपको अभी लॉगिन नहीं किया गया है। स्वीकृति के बाद अपने मोबाइल नंबर या ईमेल और पासवर्ड से लॉगिन करें।"
                                    ),
                                    style = MaterialTheme.typography.bodyMedium
                                )
                            }
                        }
                        Button(onClick = { onSwitchToLogin() }, modifier = Modifier.fillMaxWidth()) {
                            Text(ksolText("Back to Student Login", "विद्यार्थी लॉगिन पर लौटें"))
                        }
                    }
                } else {
                    if (onStartGoogleRegistration != null && step == 1) {
                        OutlinedCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                                Text(
                                    ksolText("Instant access with Google", "Google से तुरंत पंजीकरण"),
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    ksolText(
                                        "Verify your Google account to register across School, Competitive, College or General categories.",
                                        "स्कूली, प्रतियोगी, कॉलेज या सामान्य श्रेणी में पंजीकरण के लिए Google खाता सत्यापित करें।"
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                OutlinedButton(
                                    enabled = !busy,
                                    onClick = {
                                        password = ""
                                        confirmPassword = ""
                                        onStartGoogleRegistration()
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(ksolText("Register with Google", "Google से पंजीकरण करें"))
                                }
                            }
                        }
                    }

                    // Compact step progress bar
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        val stepTitle = when (step) {
                            1 -> ksolText("Step 1 of 3 · Personal & Academic", "चरण 1 / 3 · व्यक्तिगत एवं शैक्षणिक")
                            2 -> ksolText("Step 2 of 3 · Location Details", "चरण 2 / 3 · स्थान विवरण")
                            else -> ksolText("Step 3 of 3 · Account Security", "चरण 3 / 3 · खाता सुरक्षा")
                        }
                        Text(stepTitle, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                        LinearProgressIndicator(progress = { step / 3f }, modifier = Modifier.fillMaxWidth())
                    }

                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                    ) {
                        when (step) {
                            1 -> {
                                OutlinedTextField(
                                    value = studentName,
                                    onValueChange = { studentName = it.take(120); validationMessage = null },
                                    label = { Text(ksolText("Student full name *", "विद्यार्थी का पूरा नाम *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    isError = studentName.isNotEmpty() && studentName.isBlank(),
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                RegistrationDropdown(
                                    label = ksolText("Class *", "कक्षा *"),
                                    selected = studentClass,
                                    options = (6..12).map { it.toString() },
                                    display = { level -> ksolText("Class $level", "कक्षा $level") },
                                    enabled = !busy,
                                    onSelect = { studentClass = it; validationMessage = null }
                                )
                                OutlinedTextField(
                                    value = rollNo,
                                    onValueChange = { rollNo = it.take(40); validationMessage = null },
                                    label = { Text(ksolText("Roll number *", "रोल नंबर *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    isError = rollNo.isNotEmpty() && rollNo.isBlank(),
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                RegistrationDropdown(
                                    label = ksolText("School name *", "विद्यालय का नाम *"),
                                    selected = schoolChoice,
                                    options = listOf(DEFAULT_KSOL_SCHOOL, "Other"),
                                    display = { option ->
                                        if (option == "Other") ksolText("Other school", "अन्य विद्यालय") else option
                                    },
                                    enabled = !busy,
                                    onSelect = { schoolChoice = it; validationMessage = null }
                                )
                                if (schoolChoice == "Other") {
                                    OutlinedTextField(
                                        value = otherSchool,
                                        onValueChange = { otherSchool = it.take(160); validationMessage = null },
                                        label = { Text(ksolText("Enter school name *", "विद्यालय का नाम लिखें *")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        isError = otherSchool.isNotEmpty() && otherSchool.isBlank(),
                                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                            2 -> {
                                OutlinedTextField(
                                    value = country,
                                    onValueChange = { country = it.take(80); validationMessage = null },
                                    label = { Text(ksolText("Country *", "देश *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                RegistrationDropdown(
                                    label = ksolText("State / UT *", "राज्य / केंद्रशासित प्रदेश *"),
                                    selected = state,
                                    options = registrationStates,
                                    display = { it },
                                    enabled = !busy,
                                    onSelect = { state = it; validationMessage = null }
                                )
                                OutlinedTextField(
                                    value = district,
                                    onValueChange = { district = it.take(80); validationMessage = null },
                                    label = { Text(ksolText("District *", "जिला *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    isError = district.isNotBlank() && district.any { it.isDigit() || it in "@/\\" || it.isISOControl() },
                                    supportingText = {
                                        Text(ksolText("District name only, without numbers or full address.", "केवल जिले का नाम लिखें, नंबर या पूरा पता नहीं।"))
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                RegistrationDropdown(
                                    label = ksolText("Area type *", "क्षेत्र का प्रकार *"),
                                    selected = areaType,
                                    options = studentAreaTypes,
                                    display = { value ->
                                        when (value) {
                                            "village" -> ksolText("Village", "गाँव")
                                            "city" -> ksolText("City", "शहर")
                                            "town" -> ksolText("Town", "कस्बा")
                                            else -> ksolText("Other", "अन्य")
                                        }
                                    },
                                    enabled = !busy,
                                    onSelect = { areaType = it; validationMessage = null }
                                )
                                OutlinedTextField(
                                    value = localityName,
                                    onValueChange = { localityName = it.take(160); validationMessage = null },
                                    label = { Text(ksolText("Village / City / Town name *", "गाँव / शहर / कस्बे का नाम *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = pinCode,
                                    onValueChange = { pinCode = it.filter(Char::isDigit).take(6); validationMessage = null },
                                    label = { Text(ksolText("PIN Code (optional)", "पिन कोड (वैकल्पिक)")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    isError = pinCode.isNotEmpty() && pinCode.length != 6,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            else -> {
                                Surface(
                                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f),
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        ksolText(
                                            "Use a real email if you want in-app OTP password recovery later. Mobile-number accounts cannot receive email OTP.",
                                            "बाद में ऐप में ईमेल OTP से पासवर्ड रीसेट के लिए वास्तविक ईमेल का प्रयोग करें। मोबाइल नंबर खातों पर ईमेल OTP नहीं भेजा जा सकता।"
                                        ),
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.padding(KsolSpace.sm)
                                    )
                                }
                                OutlinedTextField(
                                    value = identifier,
                                    onValueChange = { identifier = it.take(254); validationMessage = null; result = null },
                                    label = { Text(ksolText("Email ID or 10-digit mobile *", "ईमेल ID या 10 अंकों का मोबाइल *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    isError = identifier.isNotBlank() && !draft.identifierValid(),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = password,
                                    onValueChange = { password = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); validationMessage = null; result = null },
                                    label = { Text(ksolText("Create password *", "पासवर्ड बनाएँ *")) },
                                    enabled = !busy,
                                    singleLine = true,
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
                                    value = confirmPassword,
                                    onValueChange = { confirmPassword = it.take(StudentPasswordPolicy.MAX_UTF8_BYTES); validationMessage = null; result = null },
                                    label = { Text(ksolText("Confirm password *", "पासवर्ड की पुष्टि करें *")) },
                                    enabled = !busy,
                                    singleLine = true,
                                    visualTransformation = if (showConfirmPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                    trailingIcon = {
                                        TextButton(enabled = !busy, onClick = { showConfirmPassword = !showConfirmPassword }) {
                                            Text(if (showConfirmPassword) ksolText("Hide", "छिपाएँ") else ksolText("Show", "दिखाएँ"))
                                        }
                                    },
                                    isError = confirmPassword.isNotEmpty() && confirmPassword != password,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                                    keyboardActions = KeyboardActions(onDone = { submit() }),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                PasswordRequirementsSummary(password, confirmPassword)
                                HorizontalDivider()
                                Text(
                                    ksolText(
                                        "Before registering, review the KSOL Privacy Policy, Terms & Child Safety notice. Under 18? Please complete with a parent or guardian.",
                                        "पंजीकरण से पहले KSOL गोपनीयता नीति, नियम और बाल सुरक्षा सूचना पढ़ें। 18 वर्ष से कम आयु होने पर अभिभावक की सहायता से पूरा करें।"
                                    ),
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                    TextButton(onClick = { linkError = runCatching { uriHandler.openUri("https://krishansir.online/privacy-policy/") }.isFailure }) {
                                        Text(ksolText("Privacy", "गोपनीयता"))
                                    }
                                    TextButton(onClick = { linkError = runCatching { uriHandler.openUri("https://krishansir.online/terms-and-conditions/") }.isFailure }) {
                                        Text(ksolText("Terms", "नियम"))
                                    }
                                    TextButton(onClick = { linkError = runCatching { uriHandler.openUri("https://krishansir.online/child-safety/") }.isFailure }) {
                                        Text(ksolText("Child safety", "बाल सुरक्षा"))
                                    }
                                }
                                if (linkError) {
                                    Text(
                                        ksolText("Could not open link in browser.", "ब्राउज़र में लिंक नहीं खुल सका।"),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.error
                                    )
                                }
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Checkbox(
                                        checked = acceptedTerms,
                                        onCheckedChange = { acceptedTerms = it; validationMessage = null },
                                        enabled = !busy
                                    )
                                    Text(
                                        ksolText(
                                            "I confirm my details are accurate and accept KSOL privacy and registration terms.",
                                            "मैं पुष्टि करता/करती हूँ कि विवरण सही हैं और मैं KSOL गोपनीयता एवं पंजीकरण नियम स्वीकार करता/करती हूँ।"
                                        ),
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }

                        if (validationMessage != null) {
                            Text(
                                validationMessage.orEmpty(),
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }

                        result?.let { status ->
                            val errorText = when (status) {
                                NativeRegistrationResult.DuplicateAccount -> ksolText(
                                    "An account already exists with this email or mobile number. Do not create a duplicate account — go back to Sign in or use Forgot password.",
                                    "इस ईमेल या मोबाइल नंबर से पहले से एक खाता मौजूद है। डुप्लीकेट खाता न बनाएँ — लॉगिन पर वापस जाएँ या पासवर्ड भूल गए विकल्प का प्रयोग करें।"
                                )
                                NativeRegistrationResult.RateLimited -> ksolText(
                                    "Too many attempts right now. Please wait a few minutes before trying again.",
                                    "अभी बहुत अधिक प्रयास हो चुके हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।"
                                )
                                NativeRegistrationResult.DisabledOrPolicyBlocked -> ksolText(
                                    "New registrations are temporarily paused. Please try again later or contact support.",
                                    "नया पंजीकरण अस्थायी रूप से बंद है। कृपया बाद में प्रयास करें या सहायता से संपर्क करें।"
                                )
                                NativeRegistrationResult.InvalidInput -> ksolText(
                                    "Please check all entered fields and password requirements.",
                                    "कृपया सभी दर्ज विवरण और पासवर्ड नियम जाँचें।"
                                )
                                NativeRegistrationResult.Unavailable -> ksolText(
                                    "Could not confirm registration right now. Check your internet and try again.",
                                    "अभी पंजीकरण की पुष्टि नहीं हो सकी। इंटरनेट जाँचकर पुनः प्रयास करें।"
                                )
                                NativeRegistrationResult.SubmittedPendingApproval -> ""
                            }
                            if (errorText.isNotEmpty()) {
                                Surface(
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    contentColor = MaterialTheme.colorScheme.onErrorContainer,
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(Modifier.padding(KsolSpace.sm), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(errorText, style = MaterialTheme.typography.bodySmall)
                                        if (status == NativeRegistrationResult.DuplicateAccount) {
                                            TextButton(onClick = { onSwitchToLogin() }) {
                                                Text(ksolText("Go to Student Login", "विद्यार्थी लॉगिन पर जाएँ"))
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                        if (step > 1) {
                            OutlinedButton(
                                enabled = !busy,
                                onClick = { validationMessage = null; step -= 1 },
                                modifier = Modifier.weight(1f)
                            ) { Text(ksolText("Back", "पीछे")) }
                        }
                        if (step < 3) {
                            Button(
                                enabled = !busy,
                                onClick = {
                                    validationMessage = null
                                    if (step == 1 && !draft.step1Valid()) {
                                        validationMessage = invalidStep1Msg
                                    } else if (step == 2 && !draft.step2Valid()) {
                                        validationMessage = invalidStep2Msg
                                    } else {
                                        step += 1
                                    }
                                },
                                modifier = Modifier.weight(1f)
                            ) { Text(ksolText("Continue", "आगे बढ़ें")) }
                        } else {
                            Button(
                                enabled = !busy && draft.isValid(),
                                onClick = { submit() },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    if (busy) ksolText("Creating…", "बन रहा है…")
                                    else ksolText("Create account", "खाता बनाएँ")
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

@Composable
private fun RegistrationDropdown(
    label: String,
    selected: String,
    options: List<String>,
    display: @Composable (String) -> String,
    enabled: Boolean,
    onSelect: (String) -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        OutlinedButton(
            onClick = { expanded = true },
            enabled = enabled,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                "$label: " + display(selected),
                modifier = Modifier.weight(1f)
            )
            Text("▾")
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(display(option)) },
                    onClick = {
                        onSelect(option)
                        expanded = false
                    }
                )
            }
        }
    }
}
