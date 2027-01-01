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
import online.krishansir.shared.ksolText

@Composable
internal fun NativeProfileEditor(mode: String, profile: OwnStudentProfile, api: StudentProfileClient,
    controller: StudentSessionController, owner: String, close: ()->Unit) {
    var state by remember { mutableStateOf(profile.state.orEmpty()) }
    var district by remember { mutableStateOf(profile.district.orEmpty()) }
    var choices by remember { mutableStateOf(profile.exams) }
    var targets by remember { mutableStateOf<Set<String>?>(null) }
    var loading by remember { mutableStateOf(mode=="exams") }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<ProfileEditResult?>(null) }
    var menu by remember { mutableStateOf(false) }
    val scope=rememberCoroutineScope()
    LaunchedEffect(mode) {
        if(mode=="exams") {
            targets=api.activeTargets()
            loading=false
        }
    }
    Dialog(onDismissRequest={if(!busy) close()},properties=DialogProperties(usePlatformDefaultWidth=false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                    Text(if(mode=="region") ksolText("Edit region","क्षेत्रीय विवरण") else ksolText("Target examinations","लक्षित परीक्षाएँ"),style=MaterialTheme.typography.titleLarge)
                    TextButton(onClick=close,enabled=!busy) { Text(ksolText("Close","बंद करें")) }
                }
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    if(mode=="region") {
                        val stateDistricts = registrationDistricts[state].orEmpty()
                        var districtMenu by remember { mutableStateOf(false) }
                        var districtOther by remember(state) { mutableStateOf(district.isNotBlank() && district !in stateDistricts) }
                        Box {
                            OutlinedButton(onClick={menu=true},enabled=!busy,modifier=Modifier.fillMaxWidth()) {
                                Text(state.ifBlank { ksolText("Select State / UT","राज्य / केंद्रशासित प्रदेश चुनें") })
                            }
                            DropdownMenu(menu,{menu=false},modifier=Modifier.heightIn(max=320.dp)) {
                                (listOf("")+registrationStates).forEach { option ->
                                    DropdownMenuItem(text={Text(option.ifBlank { ksolText("Not specified","निर्दिष्ट नहीं") })},onClick={
                                        if(state!=option) { district=""; districtOther=false }
                                        state=option;menu=false
                                    })
                                }
                            }
                        }
                        Box {
                            OutlinedButton(onClick={districtMenu=true},enabled=!busy&&state.isNotEmpty(),modifier=Modifier.fillMaxWidth()) {
                                val shown = if (districtOther) ksolText("Other / not listed","अन्य / सूची में नहीं")
                                else district.ifBlank { ksolText("Select district","जिला चुनें") }
                                Text(shown)
                            }
                            DropdownMenu(districtMenu,{districtMenu=false},modifier=Modifier.heightIn(max=320.dp)) {
                                (stateDistricts+listOf("__other")).forEach { option ->
                                    DropdownMenuItem(
                                        text={Text(if(option=="__other") ksolText("Other / not listed","अन्य / सूची में नहीं") else option)},
                                        onClick={
                                            if(status!=ProfileEditResult.Saved) status=null
                                            if(option=="__other") { districtOther=true; district="" }
                                            else { districtOther=false; district=option }
                                            districtMenu=false
                                        }
                                    )
                                }
                            }
                        }
                        if(districtOther) {
                            OutlinedTextField(
                                value = district,
                                onValueChange = { district = it.take(80); if (status != ProfileEditResult.Saved) status = null },
                                label = { Text(ksolText("District name","जिले का नाम")) },
                                enabled = !busy && state.isNotEmpty(),
                                isError = district.any { it.isDigit() || it.isISOControl() || it in "@/\\" },
                                supportingText = { Text(ksolText("Letters only, without numbers or full address.", "केवल अक्षर लिखें, नंबर या पूरा पता नहीं।")) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    } else {
                        if(loading) CircularProgressIndicator()
                        else if(targets==null) Text(ksolText("Active examination list unavailable. Reopen to retry.","सक्रिय परीक्षा सूची उपलब्ध नहीं है। फिर खोलें।"))
                        else {
                            Text(ksolText("Select 1–11 exams. The first selected is your primary exam.","1–11 परीक्षाएँ चुनें। पहली परीक्षा मुख्य होगी।"))
                            (targets.orEmpty()+profile.exams).sorted().forEach { option ->
                                Row {
                                    Checkbox(option in choices,{ checked ->
                                        if (status != ProfileEditResult.Saved) status = null
                                        choices=if(checked && choices.size<11) choices+option else if(!checked) choices-option else choices
                                    },enabled=!busy)
                                    Text(option)
                                }
                            }
                            Text(ksolText("Primary: ","मुख्य परीक्षा: ")+choices.firstOrNull().orEmpty())
                        }
                    }
                    Text(
                        if (mode == "region") ksolText(
                            "Verified Google account and current profile version required. Server eligibility rules apply.",
                            "सत्यापित Google खाता और वर्तमान प्रोफ़ाइल संस्करण आवश्यक हैं। सर्वर के पात्रता नियम लागू हैं।"
                        ) else ksolText(
                            "Current profile version required. Previous attempts and results are retained.",
                            "वर्तमान प्रोफ़ाइल संस्करण आवश्यक है। पुराने प्रयास और परिणाम सुरक्षित रहते हैं।"
                        ),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                status?.let { value ->
                    val isError = value != ProfileEditResult.Saved
                    Text(when(value) {
                        ProfileEditResult.Saved -> ksolText("Saved. Close to refresh profile.","सुरक्षित। प्रोफ़ाइल अपडेट करने के लिए बंद करें।")
                        ProfileEditResult.Conflict -> ksolText("Profile changed. Close and refresh before retrying.","प्रोफ़ाइल बदल गई है। बंद करके रिफ्रेश करें।")
                        ProfileEditResult.ActiveTest -> ksolText("Finish the active test before removing its exam.","जारी टेस्ट पूरा करने के बाद परीक्षा हटाएँ।")
                        ProfileEditResult.Denied -> ksolText("Account not eligible for this change.","खाता इस बदलाव के लिए पात्र नहीं है।")
                        ProfileEditResult.Invalid -> ksolText("Check the entered details.","दर्ज विवरण जाँचें।")
                        ProfileEditResult.Unavailable -> ksolText("Save not confirmed. Close and refresh before retrying.","बदलाव की पुष्टि नहीं हुई। पुनः प्रयास से पहले बंद करके रिफ्रेश करें।")
                    }, color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                }
                if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                val districtOk = district.none { it.isDigit() || it.isISOControl() || it in "@/\\" }
                Button(enabled=!busy && status != ProfileEditResult.Saved && status != ProfileEditResult.Conflict && if(mode=="region") ((state.isNotEmpty()||district.isBlank()) && districtOk) else targets!=null&&choices.size in 1..11,
                    modifier=Modifier.fillMaxWidth(),onClick={
                        busy=true
                        status=null
                        scope.launch {
                            try {
                                if(controller.verifiedSession()?.userId!=owner) status=ProfileEditResult.Denied
                                else status=if(mode=="region") api.saveRegion(profile,state,district) else api.saveExams(profile,choices)
                            } finally { busy=false }
                        }
                    }) { Text(if (busy) ksolText("Saving…","सुरक्षित हो रहा है…") else ksolText("Save changes","बदलाव सुरक्षित करें")) }
            }
        }
    }
}
