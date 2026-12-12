package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.launch

/** Only called with an explicitly approved native browser callback bridge. */
@Composable
internal fun NativeLearnerRegistration(client: GoogleLearnerRegistrationClient, browser: GoogleBrowserHandoff, close: () -> Unit) {
    var categories by remember { mutableStateOf<Set<String>?>(null) }
    var exams by remember { mutableStateOf<Set<String>>(emptySet()) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var complete by remember { mutableStateOf(false) }
    var attempted by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    fun dismiss() {
        if(busy) return
        busy = true
        scope.launch { try { client.clear() } finally { busy = false; close() } }
    }
    Dialog(onDismissRequest = { dismiss() }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Student registration",style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = { dismiss() },enabled = !busy) { Text("Close") }
                }
                if(complete) {
                    Text("Active student profile confirmed. Close and sign in with Google.")
                } else if(categories == null) {
                    Text("Verify your Google account using the secure system browser. No passwords or OTPs are collected by KSOL.")
                    Button(enabled = !busy,onClick = {
                        busy = true; status = ""
                        scope.launch {
                            try {
                                if(client.authorize(browser)) {
                                    val available = client.categories()
                                    if(available.isNullOrEmpty()) { client.clear(); status = "Registration settings unavailable." }
                                    else { exams = client.examTargets().orEmpty(); categories = available }
                                } else status = "Google verification or registration eligibility could not be confirmed."
                            } finally { busy = false }
                        }
                    }) { Text("Verify with Google") }
                } else {
                    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        LearnerFields(categories.orEmpty(),exams,!busy && !attempted) { draft ->
                            busy = true; attempted = true; status = ""
                            scope.launch {
                                try {
                                    if(client.submit(draft)) { complete = true; client.clear() }
                                    else status = "Registration not confirmed. Close and check your account before another attempt."
                                } finally { busy = false }
                            }
                        }
                    }
                }
                if(busy) CircularProgressIndicator()
                if(status.isNotEmpty()) Text(status,color = MaterialTheme.colorScheme.error)
            }
        }
    }
}
@Composable
private fun LearnerFields(categories: Set<String>, exams: Set<String>, enabled: Boolean, submit: (LearnerRegistrationDraft)->Unit) {
    var category by remember { mutableStateOf(categories.sorted().first()) }
    var name by remember { mutableStateOf("") }; var grade by remember { mutableStateOf("10") }
    var roll by remember { mutableStateOf("") }; var school by remember { mutableStateOf("") }
    var board by remember { mutableStateOf("") }; var course by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }; var interest by remember { mutableStateOf("") }
    var state by remember { mutableStateOf("") }; var district by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }; var kind by remember(category) { mutableStateOf("guardian") }
    var authorized by remember(category) { mutableStateOf(false) }; var whatsapp by remember(category) { mutableStateOf(false) }
    var consent by remember { mutableStateOf(false) }
    var selected by remember(category) { mutableStateOf<Set<String>>(emptySet()) }
    Text("1 · Learner details / विद्यार्थी विवरण",style = MaterialTheme.typography.titleMedium)
    Choice("Category",category,categories.sorted(),enabled) { category = it }
    Field("Full name / नाम",name,enabled) { name = it.take(120) }
    when(category) {
        "school" -> { Choice("Class",grade,(6..12).map(Int::toString),enabled) { grade = it }; Field("School",school,enabled) { school = it }; Field("Roll number (optional)",roll,enabled) { roll = it }; Field("Board (optional)",board,enabled) { board = it } }
        "competitive" -> { Text("Select exams (maximum 11)"); exams.sorted().forEach { value -> Row { Checkbox(value in selected,{ checked -> selected = if(checked && selected.size < 11) selected+value else if(!checked) selected-value else selected },enabled=enabled); Text(value) } } }
        "higher" -> { Field("Course",course,enabled) { course = it }; Field("Institution",institution,enabled) { institution = it } }
        "general" -> Field("Learning interest",interest,enabled) { interest = it }
    }
    Choice("State / UT",state,registrationStates,enabled) { state = it; district = "" }
    Field("District / जिला",district,enabled) { district = it.take(80) }
    HorizontalDivider()
    Text("2 · Contact and consent / संपर्क व सहमति",style = MaterialTheme.typography.titleMedium)
    Choice("Adult contact owner",kind,if(category == "school") listOf("guardian") else listOf("guardian","adult_self"),enabled) { kind = it; authorized = false }
    Field("Adult Indian mobile number",mobile,enabled) { mobile = it.filter(Char::isDigit).take(10) }
    Text("Only enter an adult learner’s or parent/guardian’s number. This number is not OTP verified.")
    Row { Checkbox(authorized,{ authorized = it },enabled=enabled); Text("Adult owner authorizes essential account contact.") }
    Row { Checkbox(whatsapp,{ whatsapp = it },enabled=enabled); Text("Optional WhatsApp invitations. No automatic group joining.") }
    Row { Checkbox(consent,{ consent = it },enabled=enabled); Text("I have reviewed the KSOL privacy and registration terms. Children need guardian assistance.") }
    val draft = LearnerRegistrationDraft(name,category,grade,roll,school,selected.sorted(),board,course,institution,interest,state,district,mobile,kind,authorized,whatsapp,consent)
    Button(onClick = { submit(draft) },enabled = enabled && draft.payload(categories,exams) != null,modifier = Modifier.fillMaxWidth()) { Text("Register learner") }
}
@Composable
private fun Field(label: String,value: String,enabled: Boolean,change: (String)->Unit) {
    OutlinedTextField(value,{ change(it.take(200)) },label={Text(label)},enabled=enabled,singleLine=true,modifier=Modifier.fillMaxWidth())
}
@Composable
private fun Choice(label: String,value: String,options: List<String>,enabled: Boolean,change: (String)->Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick={open=true},enabled=enabled,modifier=Modifier.fillMaxWidth()) { Text(label+": "+value.ifBlank { "Select" }) }
        DropdownMenu(open,onDismissRequest={open=false}) { options.forEach { option -> DropdownMenuItem(text={Text(option)},onClick={change(option);open=false}) } }
    }
}
