package online.krishansir.shared.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText

/**
 * Canonical Universal Learner Registration dialog matching src/components/GoogleStudentRegistration.tsx
 * for both Android and iOS. Supports school, competitive (including teaching exams such as HTET/CTET),
 * higher education, and general learners — dynamically showing category-specific fields and never
 * requiring school fields from non-school learners.
 *
 * Uses only existing backend contracts (ksol_registration_categories, teacher_exam_master,
 * and ksol_register_google_learner_region).
 */
@Composable
internal fun NativeLearnerRegistration(
    client: GoogleLearnerRegistrationClient?,
    browser: GoogleBrowserHandoff?,
    close: () -> Unit,
    onSwitchToLogin: () -> Unit = close
) {
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current

    // Categories are server-controlled once Google is verified; default preview displays all 4 website categories.
    var categories by remember { mutableStateOf(registrationCategories) }
    var availableExams by remember { mutableStateOf(registrationDefaultExams.toSet()) }
    var googleVerified by remember { mutableStateOf(false) }
    var step by remember { mutableStateOf(1) }

    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("school") }
    var grade by remember { mutableStateOf("10") }
    var board by remember { mutableStateOf("") }
    var school by remember { mutableStateOf("") }
    var roll by remember { mutableStateOf("") }
    var selectedExams by remember(category) { mutableStateOf<Set<String>>(emptySet()) }
    var course by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var interest by remember { mutableStateOf("") }
    var state by remember { mutableStateOf("") }
    var district by remember { mutableStateOf("") }
    var districtOther by remember { mutableStateOf(false) }

    var mobile by remember { mutableStateOf("") }
    var contactKind by remember(category) { mutableStateOf(if (category == "school") "guardian" else "") }
    var adultAuthorized by remember(category) { mutableStateOf(false) }
    var whatsapp by remember(category) { mutableStateOf(false) }
    var consent by remember { mutableStateOf(false) }

    var busy by remember { mutableStateOf(false) }
    var complete by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var statusIsError by remember { mutableStateOf(true) }
    var linkError by remember { mutableStateOf(false) }

    // Fetch live active public exams from teacher_exam_master when available (non-sensitive public read).
    LaunchedEffect(client) {
        if (client != null && !googleVerified) {
            val liveExams = client.publicExamTargets()
            if (!liveExams.isNullOrEmpty()) {
                availableExams = (registrationDefaultExams.toSet() + liveExams)
            }
        }
    }

    val draft = LearnerRegistrationDraft(
        name = name,
        category = category,
        grade = grade,
        roll = roll,
        school = school,
        exams = selectedExams.toList(),
        board = board,
        course = course,
        institution = institution,
        interest = interest,
        state = state,
        district = district,
        mobile = mobile,
        contactKind = contactKind,
        adultAuthorized = adultAuthorized,
        whatsapp = whatsapp,
        consent = consent
    )

    val orderedExams = remember(availableExams) {
        registrationDefaultExams.filter { it in availableExams } +
            availableExams.filter { it !in registrationDefaultExams }.sorted()
    }

    fun dismiss() {
        if (busy) return
        if (client == null) {
            close()
            return
        }
        busy = true
        scope.launch {
            try { client.clear() }
            finally { busy = false; close() }
        }
    }

    val settingsUnavailableMsg = ksolText(
        "Registration settings could not be loaded from server. Please retry.",
        "सर्वर से पंजीकरण सेटिंग्स लोड नहीं हो सकीं। कृपया पुनः प्रयास करें।"
    )
    val unverifiedGoogleMsg = ksolText(
        "Please verify with a Google account that has a confirmed email address.",
        "कृपया सत्यापित ईमेल वाले Google खाते से सत्यापन करें।"
    )
    val adminAccountMsg = ksolText(
        "This Google account is a staff/admin account. Use the appropriate portal instead.",
        "यह Google खाता स्टाफ/एडमिन खाता है। कृपया संबंधित पोर्टल का प्रयोग करें।"
    )
    val duplicateProfileMsg = ksolText(
        "This Google account already has a student profile. Go back to Student Login instead of creating a duplicate account.",
        "इस Google खाते पर पहले से एक विद्यार्थी प्रोफ़ाइल मौजूद है। डुप्लीकेट खाता न बनाएँ — लॉगिन पर वापस जाएँ।"
    )
    val rateLimitedMsg = ksolText(
        "Too many attempts right now. Please wait a few minutes and retry.",
        "अभी बहुत अधिक प्रयास हुए हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें।"
    )
    val authUnavailableMsg = ksolText(
        "Google verification could not be confirmed. Check your internet and try again.",
        "Google सत्यापन की पुष्टि नहीं हो सकी। इंटरनेट जाँचकर पुनः प्रयास करें।"
    )
    val submitDeniedMsg = ksolText(
        "This account is not eligible for new student registration. Contact support if needed.",
        "यह खाता नए विद्यार्थी पंजीकरण के लिए पात्र नहीं है। सहायता से संपर्क करें।"
    )
    val submitFailedMsg = ksolText(
        "Registration could not be confirmed. Check your account before attempting again.",
        "पंजीकरण की पुष्टि नहीं हो सकी। पुनः प्रयास से पहले अपना खाता जाँचें।"
    )
    val verifiedMsg = ksolText(
        "Google account verified. Complete your learner profile below.",
        "Google खाता सत्यापित हुआ। नीचे अपना विद्यार्थी विवरण पूरा करें।"
    )
    val browserOpenFailedMsg = ksolText(
        "Could not open krishansir.online in your browser.",
        "आपके ब्राउज़र में krishansir.online नहीं खुल सका।"
    )

    fun startGoogleVerify() {
        if (busy || client == null || browser == null) return
        busy = true
        statusMessage = ""
        statusIsError = true
        scope.launch {
            try {
                when (client.authorizeWithStatus(browser)) {
                    GoogleRegistrationAuthResult.Authorized -> {
                        val serverCategories = client.categories()
                        if (serverCategories.isNullOrEmpty()) {
                            client.clear()
                            statusMessage = settingsUnavailableMsg
                        } else {
                            val serverExams = client.examTargets().orEmpty()
                            if (serverExams.isNotEmpty()) availableExams = serverExams
                            categories = serverCategories
                            if (category !in serverCategories) {
                                category = registrationCategoryOrder.firstOrNull { it in serverCategories }
                                    ?: serverCategories.first()
                            }
                            googleVerified = true
                            statusMessage = verifiedMsg
                            statusIsError = false
                        }
                    }
                    GoogleRegistrationAuthResult.Cancelled -> Unit
                    GoogleRegistrationAuthResult.UnverifiedGoogle -> statusMessage = unverifiedGoogleMsg
                    GoogleRegistrationAuthResult.AdminOrStaffAccount -> statusMessage = adminAccountMsg
                    GoogleRegistrationAuthResult.DuplicateExistingProfile -> statusMessage = duplicateProfileMsg
                    GoogleRegistrationAuthResult.RateLimited -> statusMessage = rateLimitedMsg
                    GoogleRegistrationAuthResult.Unavailable -> statusMessage = authUnavailableMsg
                }
            } finally {
                busy = false
            }
        }
    }

    val submitInvalidMsg = ksolText(
        "Please review all required fields for your selected category.",
        "कृपया अपनी चुनी हुई श्रेणी के सभी आवश्यक विवरण जाँचें।"
    )

    fun submitUniversal() {
        if (busy || client == null || !googleVerified || draft.payload(categories, availableExams) == null) return
        busy = true
        statusMessage = ""
        statusIsError = true
        scope.launch {
            try {
                when (client.submitWithStatus(draft)) {
                    GoogleRegistrationSubmitResult.Confirmed -> {
                        complete = true
                        client.clear()
                    }
                    GoogleRegistrationSubmitResult.DuplicateAccount -> statusMessage = duplicateProfileMsg
                    GoogleRegistrationSubmitResult.DeniedOrIneligible -> statusMessage = submitDeniedMsg
                    GoogleRegistrationSubmitResult.RateLimited -> statusMessage = rateLimitedMsg
                    GoogleRegistrationSubmitResult.InvalidInput -> statusMessage = submitInvalidMsg
                    GoogleRegistrationSubmitResult.Unavailable -> statusMessage = submitFailedMsg
                }
            } finally {
                busy = false
            }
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
                            ksolText("UNIVERSAL REGISTRATION", "सार्वभौमिक पंजीकरण"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            ksolText("Create Your Account", "अपना खाता बनाएँ"),
                            style = MaterialTheme.typography.titleLarge
                        )
                    }
                    TextButton(enabled = !busy, onClick = { dismiss() }) {
                        Text(ksolText("Close", "बंद करें"))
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
                                ksolText("Active learner profile confirmed", "सक्रिय विद्यार्थी प्रोफ़ाइल सत्यापित"),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                ksolText(
                                    "Your account is ready. Return to login and tap Continue with Google to open your personalized dashboard.",
                                    "आपका खाता तैयार है। लॉगिन पर लौटकर अपना व्यक्तिगत डैशबोर्ड खोलने के लिए 'Google से आगे बढ़ें' दबाएँ।"
                                ),
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                    Button(onClick = { onSwitchToLogin() }, modifier = Modifier.fillMaxWidth()) {
                        Text(ksolText("Back to Student Login", "विद्यार्थी लॉगिन पर लौटें"))
                    }
                } else {
                    // Compact 2-step indicator matching website Universal Registration
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        val stepLabel = if (step == 1) {
                            ksolText("Step 1 of 2 · Learner Profile", "चरण 1 / 2 · शिक्षार्थी विवरण")
                        } else {
                            ksolText("Step 2 of 2 · Contact & Consent", "चरण 2 / 2 · संपर्क एवं सहमति")
                        }
                        Text(stepLabel, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                        LinearProgressIndicator(progress = { step / 2f }, modifier = Modifier.fillMaxWidth())
                    }

                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                    ) {
                        if (step == 1) {
                            // Google verification status banner (matches website Universal Registration)
                            Surface(
                                color = if (googleVerified) MaterialTheme.colorScheme.tertiaryContainer
                                else MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.5f),
                                shape = MaterialTheme.shapes.small,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(Modifier.padding(KsolSpace.sm), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        if (googleVerified) ksolText("✓ Google account verified", "✓ Google खाता सत्यापित")
                                        else if (browser != null) ksolText("Verify with Google to complete registration", "पंजीकरण पूरा करने के लिए Google से सत्यापित करें")
                                        else ksolText("Universal Learner Onboarding · Google verification required", "सार्वभौमिक विद्यार्थी पंजीकरण · Google सत्यापन आवश्यक"),
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Text(
                                        if (googleVerified) ksolText(
                                            "School identity is not verified. Enter your own details.",
                                            "विद्यालय पहचान सत्यापित नहीं है। अपना स्वयं का विवरण भरें।"
                                        ) else if (browser != null) ksolText(
                                            "No separate password signup or school-only form is required for eligible learners.",
                                            "पात्र शिक्षार्थियों के लिए अलग पासवर्ड साइनअप या केवल स्कूली फ़ॉर्म आवश्यक नहीं है।"
                                        ) else ksolText(
                                            "Choose your learner category below to preview & validate your details. Final Google identity verification opens the official KSOL site until verified app links are deployed.",
                                            "अपनी श्रेणी चुनकर विवरण जाँचें। सत्यापित ऐप लिंक चालू होने तक अंतिम Google पहचान सत्यापन आधिकारिक KSOL वेबसाइट पर होगा।"
                                        ),
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                    if (!googleVerified && browser != null && client != null) {
                                        OutlinedButton(
                                            enabled = !busy,
                                            onClick = { startGoogleVerify() },
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                if (busy) ksolText("Verifying…", "सत्यापन जारी है…")
                                                else ksolText("Verify with Google", "Google से सत्यापित करें")
                                            )
                                        }
                                    }
                                }
                            }

                            OutlinedTextField(
                                value = name,
                                onValueChange = { name = it.take(120); statusMessage = "" },
                                label = { Text(ksolText("Full name *", "पूरा नाम *")) },
                                placeholder = { Text(ksolText("Enter your full name", "अपना पूरा नाम दर्ज करें")) },
                                enabled = !busy,
                                singleLine = true,
                                isError = name.isNotEmpty() && name.isBlank(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Text(
                                ksolText("Choose learning category *", "अध्ययन श्रेणी चुनें *"),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            val categoryMeta = listOf(
                                Triple("school", ksolText("School Student", "स्कूली विद्यार्थी"), ksolText("Classes 6–12", "कक्षा 6–12")),
                                Triple("competitive", ksolText("Competitive Exams", "प्रतियोगी परीक्षाएँ"), ksolText("HTET, CTET, UPSC, SSC & more", "HTET, CTET, UPSC, SSC आदि")),
                                Triple("higher", ksolText("College / University", "कॉलेज / विश्वविद्यालय"), ksolText("Higher education", "उच्च शिक्षा")),
                                Triple("general", ksolText("General Learner", "सामान्य शिक्षार्थी"), ksolText("Explore your interests", "रुचि के अनुसार अध्ययन"))
                            ).filter { it.first in categories }

                            categoryMeta.chunked(2).forEach { pair ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                                    pair.forEach { (id, title, subtitle) ->
                                        val selected = category == id
                                        Surface(
                                            onClick = {
                                                if (!busy && category != id) {
                                                    category = id
                                                    statusMessage = ""
                                                }
                                            },
                                            shape = MaterialTheme.shapes.medium,
                                            color = if (selected) MaterialTheme.colorScheme.primaryContainer
                                            else MaterialTheme.colorScheme.surface,
                                            border = BorderStroke(
                                                if (selected) 2.dp else 1.dp,
                                                if (selected) MaterialTheme.colorScheme.primary
                                                else MaterialTheme.colorScheme.outlineVariant
                                            ),
                                            modifier = Modifier.weight(1f).heightIn(min = 68.dp)
                                        ) {
                                            Column(
                                                Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalArrangement = Arrangement.spacedBy(2.dp)
                                            ) {
                                                Text(
                                                    title,
                                                    style = MaterialTheme.typography.labelLarge,
                                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    subtitle,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer
                                                    else MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }

                            // Category-specific dynamic fields (exact website parity!)
                            when (category) {
                                "school" -> {
                                    UniversalChoice(
                                        label = ksolText("Class *", "कक्षा *"),
                                        value = grade,
                                        options = (6..12).map(Int::toString),
                                        display = { ksolText("Class $it", "कक्षा $it") },
                                        enabled = !busy
                                    ) { grade = it }
                                    UniversalChoice(
                                        label = ksolText("Education board (optional)", "शिक्षा बोर्ड (वैकल्पिक)"),
                                        value = board,
                                        options = listOf("") + registrationBoards,
                                        display = { it.ifBlank { ksolText("Select board", "बोर्ड चुनें") } },
                                        enabled = !busy
                                    ) { board = it }
                                    OutlinedTextField(
                                        value = school,
                                        onValueChange = { school = it.take(160) },
                                        label = { Text(ksolText("School (optional)", "विद्यालय (वैकल्पिक)")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    OutlinedTextField(
                                        value = roll,
                                        onValueChange = { roll = it.take(40) },
                                        label = { Text(ksolText("Roll number (optional)", "रोल नंबर (वैकल्पिक)")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                "competitive" -> {
                                    Row(
                                        Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            ksolText("Target examinations *", "लक्षित परीक्षाएँ *"),
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            "${selectedExams.size} " + ksolText("selected", "चयनित"),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                    Text(
                                        ksolText(
                                            "Choose 1–11 exams (includes teaching exams like HTET, CTET, Teaching Recruitment & UGC NET/JRF). First selected is your primary exam.",
                                            "1–11 परीक्षाएँ चुनें (HTET, CTET, शिक्षण भर्ती और UGC NET/JRF सहित)। पहली चुनी परीक्षा मुख्य होगी।"
                                        ),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    orderedExams.chunked(2).forEach { pair ->
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                                            pair.forEach { exam ->
                                                val checked = exam in selectedExams
                                                FilterChip(
                                                    selected = checked,
                                                    enabled = !busy && (checked || selectedExams.size < 11),
                                                    onClick = {
                                                        selectedExams = if (checked) selectedExams - exam
                                                        else if (selectedExams.size < 11) selectedExams + exam
                                                        else selectedExams
                                                        statusMessage = ""
                                                    },
                                                    label = { Text(exam, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                                                    modifier = Modifier.weight(1f)
                                                )
                                            }
                                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                                        }
                                    }
                                }
                                "higher" -> {
                                    OutlinedTextField(
                                        value = course,
                                        onValueChange = { course = it.take(120); statusMessage = "" },
                                        label = { Text(ksolText("Course *", "पाठ्यक्रम *")) },
                                        placeholder = { Text(ksolText("e.g., B.A., M.A., B.Ed., B.Sc.", "जैसे B.A., M.A., B.Ed., B.Sc.")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        isError = course.isNotEmpty() && course.isBlank(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    OutlinedTextField(
                                        value = institution,
                                        onValueChange = { institution = it.take(160) },
                                        label = { Text(ksolText("College / University (optional)", "कॉलेज / विश्वविद्यालय (वैकल्पिक)")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                "general" -> {
                                    OutlinedTextField(
                                        value = interest,
                                        onValueChange = { interest = it.take(160) },
                                        label = { Text(ksolText("Learning interest (optional)", "अध्ययन रुचि (वैकल्पिक)")) },
                                        placeholder = { Text(ksolText("e.g., Current Affairs, Polity, GK", "जैसे समसामयिकी, राजव्यवस्था, GK")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }

                            HorizontalDivider()
                            Text(
                                ksolText("Region (for study resources)", "क्षेत्रीय विवरण (अध्ययन सामग्री हेतु)"),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            UniversalChoice(
                                label = ksolText("State / UT *", "राज्य / केंद्रशासित प्रदेश *"),
                                value = state,
                                options = registrationStates,
                                display = { it.ifBlank { ksolText("Select state / UT", "राज्य चुनें") } },
                                enabled = !busy
                            ) { nextState ->
                                if (state != nextState) {
                                    state = nextState
                                    district = ""
                                    districtOther = false
                                }
                            }
                            val stateDistricts = registrationDistricts[state].orEmpty()
                            val selectedDistrictKey = when {
                                districtOther -> "__other"
                                district.isNotBlank() && district !in stateDistricts -> "__other"
                                else -> district
                            }
                            UniversalChoice(
                                label = ksolText("District *", "जिला *"),
                                value = selectedDistrictKey,
                                options = stateDistricts + listOf("__other"),
                                display = { value ->
                                    when (value) {
                                        "__other" -> ksolText("Other / not listed", "अन्य / सूची में नहीं")
                                        "" -> ksolText("Select district", "जिला चुनें")
                                        else -> value
                                    }
                                },
                                enabled = !busy && state.isNotBlank()
                            ) { value ->
                                if (value == "__other") {
                                    districtOther = true
                                    district = ""
                                } else {
                                    districtOther = false
                                    district = value
                                }
                            }
                            if (districtOther) {
                                OutlinedTextField(
                                    value = district,
                                    onValueChange = { district = it.take(80) },
                                    label = { Text(ksolText("District name only *", "केवल जिले का नाम *")) },
                                    enabled = !busy && state.isNotBlank(),
                                    singleLine = true,
                                    isError = district.isNotBlank() && !isValidRegistrationDistrict(district),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            Text(
                                ksolText(
                                    "For regional study resources. No street address or GPS location is needed.",
                                    "क्षेत्रीय अध्ययन सामग्री के लिए। पूरा पता या GPS स्थान आवश्यक नहीं है।"
                                ),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (district.isNotBlank() && !isValidRegistrationDistrict(district)) {
                                Text(
                                    ksolText(
                                        "Enter the district name only, without numbers or address details.",
                                        "केवल जिले का नाम लिखें, नंबर या पूरा पता नहीं।"
                                    ),
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        } else {
                            // Step 2: Compact summary + Required adult educational contact + Optional WhatsApp + Consent
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                                shape = MaterialTheme.shapes.small,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(Modifier.padding(KsolSpace.sm), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(name.trim(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    val summaryDetail = when (category) {
                                        "school" -> ksolText("School Student · Class $grade", "स्कूली विद्यार्थी · कक्षा $grade")
                                        "competitive" -> ksolText("Competitive Exams", "प्रतियोगी परीक्षाएँ") + " · " + selectedExams.joinToString(", ")
                                        "higher" -> ksolText("College / University", "कॉलेज / विश्वविद्यालय") + " · " + course.trim()
                                        else -> ksolText("General Learner", "सामान्य शिक्षार्थी") +
                                            interest.trim().takeIf { it.isNotEmpty() }?.let { " · $it" }.orEmpty()
                                    }
                                    Text(summaryDetail, style = MaterialTheme.typography.bodySmall)
                                    Text("$district, $state", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }

                            OutlinedCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
                                    Text(
                                        ksolText("Required educational contact", "आवश्यक शैक्षणिक संपर्क"),
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold
                                    )
                                    OutlinedTextField(
                                        value = mobile,
                                        onValueChange = {
                                            mobile = it.filter(Char::isDigit).take(10)
                                            adultAuthorized = false
                                            whatsapp = false
                                        },
                                        label = { Text(ksolText("Indian mobile number (+91) *", "भारतीय मोबाइल नंबर (+91) *")) },
                                        placeholder = { Text(ksolText("10-digit number", "10 अंकों का नंबर")) },
                                        enabled = !busy,
                                        singleLine = true,
                                        isError = mobile.isNotEmpty() && !Regex("^[6-9][0-9]{9}$").matches(mobile),
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    val ownerOptions = if (category == "school") listOf("guardian") else listOf("guardian", "adult_self")
                                    UniversalChoice(
                                        label = ksolText("Number belongs to *", "नंबर का स्वामी *"),
                                        value = contactKind,
                                        options = ownerOptions,
                                        display = { value ->
                                            when (value) {
                                                "guardian" -> ksolText("Parent / guardian", "अभिभावक")
                                                "adult_self" -> ksolText("My own number (18+)", "मेरा नंबर (18+)")
                                                else -> ksolText("Select owner", "स्वामी चुनें")
                                            }
                                        },
                                        enabled = !busy
                                    ) { value ->
                                        contactKind = value
                                        adultAuthorized = false
                                        whatsapp = false
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Checkbox(
                                            checked = adultAuthorized,
                                            onCheckedChange = {
                                                adultAuthorized = it
                                                if (!it) whatsapp = false
                                            },
                                            enabled = !busy
                                        )
                                        Text(
                                            ksolText(
                                                "I am the adult owner of this number and authorize its use for essential educational account contact.",
                                                "मैं इस नंबर का वयस्क स्वामी हूँ और आवश्यक शैक्षणिक खाता संपर्क के लिए इसके उपयोग की अनुमति देता/देती हूँ।"
                                            ),
                                            style = MaterialTheme.typography.bodySmall,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    Text(
                                        ksolText(
                                            "Do not enter a child’s number. This number is not OTP-verified and cannot be used as verified account recovery. WhatsApp consent is separate.",
                                            "बच्चे का नंबर दर्ज न करें। नंबर OTP सत्यापित नहीं है और खाता रिकवरी के लिए उपयोग नहीं होगा। WhatsApp सहमति अलग है।"
                                        ),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            OutlinedCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        ksolText("WhatsApp Study Group Updates (Optional)", "WhatsApp अध्ययन समूह अपडेट (वैकल्पिक)"),
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Checkbox(
                                            checked = whatsapp,
                                            onCheckedChange = { whatsapp = it },
                                            enabled = !busy && draft.contactValid()
                                        )
                                        Text(
                                            ksolText(
                                                "I agree to receive optional educational WhatsApp invitations at this number. No automatic group joining; consent can be withdrawn later.",
                                                "मैं इस नंबर पर वैकल्पिक शैक्षणिक WhatsApp आमंत्रण प्राप्त करने की सहमति देता/देती हूँ। समूह में स्वतः जुड़ना नहीं होगा; सहमति बाद में वापस ले सकते हैं।"
                                            ),
                                            style = MaterialTheme.typography.bodySmall,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.xs)) {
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
                                Text(browserOpenFailedMsg, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = consent, onCheckedChange = { consent = it }, enabled = !busy)
                                Text(
                                    ksolText(
                                        "I have reviewed the privacy notice and terms. If under 18, I have reviewed them with my parent or guardian.",
                                        "मैंने गोपनीयता सूचना और नियम पढ़े हैं। 18 वर्ष से कम होने पर अभिभावक के साथ पढ़े हैं।"
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            if (!googleVerified && browser == null) {
                                Surface(
                                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.5f),
                                    shape = MaterialTheme.shapes.small,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        ksolText(
                                            "Final Google verification uses the official KSOL website (krishansir.online) because native verified App Links are not yet published. Existing accounts should sign in instead of creating duplicates.",
                                            "सत्यापित ऐप लिंक अभी प्रकाशित न होने के कारण अंतिम Google सत्यापन आधिकारिक वेबसाइट (krishansir.online) पर होगा। मौजूदा खातों से सीधे लॉगिन करें।"
                                        ),
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.padding(KsolSpace.sm)
                                    )
                                }
                            }
                        }

                        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                        if (statusMessage.isNotEmpty()) {
                            Text(
                                statusMessage,
                                color = if (statusIsError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                        if (step == 2) {
                            OutlinedButton(
                                enabled = !busy,
                                onClick = { step = 1; statusMessage = "" },
                                modifier = Modifier.weight(1f)
                            ) { Text(ksolText("Back", "पीछे")) }
                        }
                        if (step == 1) {
                            Button(
                                enabled = !busy && draft.step1Valid(categories, availableExams),
                                onClick = { step = 2; statusMessage = "" },
                                modifier = Modifier.weight(1f)
                            ) { Text(ksolText("Continue", "आगे बढ़ें")) }
                        } else if (googleVerified && client != null) {
                            Button(
                                enabled = !busy && draft.payload(categories, availableExams) != null,
                                onClick = { submitUniversal() },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    if (busy) ksolText("Submitting…", "जमा हो रहा है…")
                                    else ksolText("Complete registration", "पंजीकरण पूरा करें")
                                )
                            }
                        } else if (browser != null && client != null) {
                            Button(
                                enabled = !busy && draft.payload(categories, availableExams) != null,
                                onClick = { startGoogleVerify() },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    if (busy) ksolText("Verifying…", "सत्यापन जारी है…")
                                    else ksolText("Verify with Google", "Google से सत्यापित करें")
                                )
                            }
                        } else {
                            Button(
                                enabled = !busy && draft.payload(categories, availableExams) != null,
                                onClick = {
                                    linkError = runCatching {
                                        uriHandler.openUri(RegistrationRoutes.STUDENT)
                                    }.isFailure
                                },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(ksolText("Verify with Google ↗", "Google से सत्यापित करें ↗"))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun UniversalChoice(
    label: String,
    value: String,
    options: List<String>,
    display: @Composable (String) -> String,
    enabled: Boolean,
    onSelect: (String) -> Unit
) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = { open = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text(
                "$label: " + display(value),
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text("▾")
        }
        DropdownMenu(open, onDismissRequest = { open = false }, modifier = Modifier.heightIn(max = 320.dp)) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(display(option)) },
                    onClick = { onSelect(option); open = false }
                )
            }
        }
    }
}
