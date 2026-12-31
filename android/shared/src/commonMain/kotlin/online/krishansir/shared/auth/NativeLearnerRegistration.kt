package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText

/** Only called with an explicitly approved native browser callback bridge (verified App Links / Universal Links). */
@Composable
internal fun NativeLearnerRegistration(
    client: GoogleLearnerRegistrationClient,
    browser: GoogleBrowserHandoff,
    close: () -> Unit
) {
    var categories by remember { mutableStateOf<Set<String>?>(null) }
    var exams by remember { mutableStateOf<Set<String>>(emptySet()) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var complete by remember { mutableStateOf(false) }
    var attempted by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun dismiss() {
        if (busy) return
        busy = true
        scope.launch {
            try { client.clear() }
            finally { busy = false; close() }
        }
    }

    val settingsUnavailableMsg = ksolText("Registration settings are unavailable. Please retry.", "पंजीकरण सेटिंग्स उपलब्ध नहीं हैं। कृपया पुनः प्रयास करें।")
    val googleFailedMsg = ksolText("Google verification or registration eligibility could not be confirmed. Existing accounts should sign in instead.", "Google सत्यापन या पंजीकरण पात्रता की पुष्टि नहीं हो सकी। मौजूदा खाते से लॉगिन करें।")
    val submitFailedMsg = ksolText("Registration could not be confirmed. Close and check your account before another attempt.", "पंजीकरण की पुष्टि नहीं हो सकी। पुनः प्रयास से पहले बंद करके अपना खाता जाँचें।")

    DisposableEffect(Unit) {
        onDispose { /* Caller disposes client */ }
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
                            ksolText("GOOGLE REGISTRATION", "GOOGLE पंजीकरण"),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            ksolText("Student registration", "विद्यार्थी पंजीकरण"),
                            style = MaterialTheme.typography.titleLarge
                        )
                    }
                    TextButton(onClick = { dismiss() }, enabled = !busy) {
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
                                ksolText("Active student profile confirmed", "सक्रिय विद्यार्थी प्रोफ़ाइल सत्यापित"),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                ksolText(
                                    "Close this screen and tap Continue with Google to open your student dashboard.",
                                    "यह स्क्रीन बंद करें और डैशबोर्ड खोलने के लिए 'Google से आगे बढ़ें' दबाएँ।"
                                ),
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                    Button(onClick = { dismiss() }, modifier = Modifier.fillMaxWidth()) {
                        Text(ksolText("Back to login", "लॉगिन पर लौटें"))
                    }
                } else if (categories == null) {
                    Text(
                        ksolText(
                            "Verify your Google account using the secure system browser. No passwords or OTPs are collected by KSOL.",
                            "सुरक्षित सिस्टम ब्राउज़र के माध्यम से अपना Google खाता सत्यापित करें। KSOL कोई पासवर्ड या OTP नहीं लेता।"
                        ),
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Button(
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth(),
                        onClick = {
                            busy = true; status = ""
                            scope.launch {
                                try {
                                    if (client.authorize(browser)) {
                                        val available = client.categories()
                                        if (available.isNullOrEmpty()) {
                                            client.clear()
                                            status = settingsUnavailableMsg
                                        } else {
                                            exams = client.examTargets().orEmpty()
                                            categories = available
                                        }
                                    } else {
                                        status = googleFailedMsg
                                    }
                                } finally { busy = false }
                            }
                        }
                    ) {
                        Text(
                            if (busy) ksolText("Verifying…", "सत्यापन जारी है…")
                            else ksolText("Verify with Google", "Google से सत्यापित करें")
                        )
                    }
                } else {
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
                    ) {
                        LearnerFields(categories.orEmpty(), exams, !busy && !attempted) { draft ->
                            busy = true; attempted = true; status = ""
                            scope.launch {
                                try {
                                    if (client.submit(draft)) {
                                        complete = true
                                        client.clear()
                                    } else {
                                        status = submitFailedMsg
                                    }
                                } finally { busy = false }
                            }
                        }
                    }
                }
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (status.isNotEmpty()) {
                    Text(status, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun LearnerFields(
    categories: Set<String>,
    exams: Set<String>,
    enabled: Boolean,
    submit: (LearnerRegistrationDraft) -> Unit
) {
    var category by remember { mutableStateOf(categories.sorted().first()) }
    var name by remember { mutableStateOf("") }
    var grade by remember { mutableStateOf("10") }
    var roll by remember { mutableStateOf("") }
    var school by remember { mutableStateOf("") }
    var board by remember { mutableStateOf("") }
    var course by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var interest by remember { mutableStateOf("") }
    var state by remember { mutableStateOf("") }
    var district by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var kind by remember(category) { mutableStateOf("guardian") }
    var authorized by remember(category) { mutableStateOf(false) }
    var whatsapp by remember(category) { mutableStateOf(false) }
    var consent by remember { mutableStateOf(false) }
    var selected by remember(category) { mutableStateOf<Set<String>>(emptySet()) }

    Text(ksolText("1 · Learner details", "1 · विद्यार्थी विवरण"), style = MaterialTheme.typography.titleMedium)
    Choice(ksolText("Category", "श्रेणी"), category, categories.sorted(), enabled) { category = it }
    Field(ksolText("Full name *", "पूरा नाम *"), name, enabled) { name = it.take(120) }
    when (category) {
        "school" -> {
            Choice(ksolText("Class *", "कक्षा *"), grade, (6..12).map(Int::toString), enabled) { grade = it }
            Field(ksolText("School (optional)", "विद्यालय (वैकल्पिक)"), school, enabled) { school = it }
            Field(ksolText("Roll number (optional)", "रोल नंबर (वैकल्पिक)"), roll, enabled) { roll = it }
            Field(ksolText("Board (optional)", "बोर्ड (वैकल्पिक)"), board, enabled) { board = it }
        }
        "competitive" -> {
            Text(ksolText("Select exams (maximum 11)", "परीक्षाएँ चुनें (अधिकतम 11)"), style = MaterialTheme.typography.bodySmall)
            exams.sorted().forEach { value ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        value in selected,
                        { checked ->
                            selected = if (checked && selected.size < 11) selected + value
                            else if (!checked) selected - value else selected
                        },
                        enabled = enabled
                    )
                    Text(value)
                }
            }
        }
        "higher" -> {
            Field(ksolText("Course *", "पाठ्यक्रम *"), course, enabled) { course = it }
            Field(ksolText("Institution (optional)", "संस्थान (वैकल्पिक)"), institution, enabled) { institution = it }
        }
        "general" -> Field(ksolText("Learning interest (optional)", "अध्ययन रुचि (वैकल्पिक)"), interest, enabled) { interest = it }
    }
    Choice(ksolText("State / UT *", "राज्य / केंद्रशासित प्रदेश *"), state, registrationStates, enabled) { state = it; district = "" }
    Field(ksolText("District *", "जिला *"), district, enabled) { district = it.take(80) }
    HorizontalDivider()
    Text(ksolText("2 · Contact and consent", "2 · संपर्क एवं सहमति"), style = MaterialTheme.typography.titleMedium)
    Choice(
        ksolText("Adult contact owner *", "वयस्क संपर्क स्वामी *"),
        kind,
        if (category == "school") listOf("guardian") else listOf("guardian", "adult_self"),
        enabled
    ) { kind = it; authorized = false }
    Field(ksolText("Adult Indian mobile number *", "वयस्क भारतीय मोबाइल नंबर *"), mobile, enabled) {
        mobile = it.filter(Char::isDigit).take(10)
    }
    Text(
        ksolText(
            "Only enter an adult learner's or parent/guardian's number. This number is not OTP verified.",
            "केवल वयस्क शिक्षार्थी या अभिभावक का नंबर दर्ज करें। यह नंबर OTP से सत्यापित नहीं है।"
        ),
        style = MaterialTheme.typography.bodySmall
    )
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(authorized, { authorized = it }, enabled = enabled)
        Text(
            ksolText("Adult owner authorizes essential account contact.", "वयस्क स्वामी आवश्यक खाता संपर्क की अनुमति देता है।"),
            style = MaterialTheme.typography.bodySmall
        )
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(whatsapp, { whatsapp = it }, enabled = enabled)
        Text(
            ksolText("Optional WhatsApp invitations. No automatic group joining.", "वैकल्पिक WhatsApp आमंत्रण। स्वतः समूह में जुड़ना नहीं होगा।"),
            style = MaterialTheme.typography.bodySmall
        )
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(consent, { consent = it }, enabled = enabled)
        Text(
            ksolText(
                "I have reviewed the KSOL privacy and registration terms. Children need guardian assistance.",
                "मैंने KSOL गोपनीयता एवं पंजीकरण नियम पढ़ लिए हैं। बच्चों को अभिभावक की सहायता लेनी चाहिए।"
            ),
            style = MaterialTheme.typography.bodySmall
        )
    }
    val draft = LearnerRegistrationDraft(
        name, category, grade, roll, school, selected.sorted(), board, course, institution,
        interest, state, district, mobile, kind, authorized, whatsapp, consent
    )
    Button(
        onClick = { submit(draft) },
        enabled = enabled && draft.payload(categories, exams) != null,
        modifier = Modifier.fillMaxWidth()
    ) { Text(ksolText("Register learner", "पंजीकरण पूरा करें")) }
}

@Composable
private fun Field(label: String, value: String, enabled: Boolean, change: (String) -> Unit) {
    OutlinedTextField(
        value,
        { change(it.take(200)) },
        label = { Text(label) },
        enabled = enabled,
        singleLine = true,
        modifier = Modifier.fillMaxWidth()
    )
}

@Composable
private fun Choice(label: String, value: String, options: List<String>, enabled: Boolean, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val selectText = ksolText("Select", "चुनें")
    Box {
        OutlinedButton(onClick = { open = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text("$label: ${value.ifBlank { selectText }}", modifier = Modifier.weight(1f))
            Text("▾")
        }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            options.forEach { option ->
                DropdownMenuItem(text = { Text(option) }, onClick = { change(option); open = false })
            }
        }
    }
}
