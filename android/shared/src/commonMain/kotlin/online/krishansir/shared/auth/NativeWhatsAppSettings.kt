package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.ksolText

/** Optional WhatsApp invitation consent, independent of essential registration contact. */
@Composable
internal fun NativeWhatsAppSettings(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession)->StudentProfileClient)?, login: ()->Unit) {
    if(controller==null || factory==null) return
    val auth by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,auth) {
        session=null
        while(auth==StudentSessionState.SignedIn) {
            session=controller.verifiedSession()
            delay(500L)
        }
    }
    Text(ksolText("WhatsApp preferences","WhatsApp सहमति"),style=MaterialTheme.typography.titleMedium)
    val current=session
    if(auth!=StudentSessionState.SignedIn || current==null || current.isExpired()) {
        Text(ksolText("Sign in to manage your optional consent.","वैकल्पिक सहमति बदलने के लिए लॉगिन करें।"))
        TextButton(onClick=login) { Text(ksolText("Student login","विद्यार्थी लॉगिन")) }
        return
    }
    key(current.userId) {
        val api=remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        ConsentPanel(api,controller,current.userId)
    }
}
@Composable
private fun ConsentPanel(api: StudentProfileClient,controller: StudentSessionController,owner: String) {
    var preference by remember { mutableStateOf<WhatsAppPreference?>(null) }
    var profile by remember { mutableStateOf<OwnStudentProfile?>(null) }
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    var form by remember { mutableStateOf(false) }
    var mobile by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf("guardian") }
    var accepted by remember { mutableStateOf(false) }
    var withdraw by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    val scope=rememberCoroutineScope()
    fun resetForm() { form=false;mobile="";kind="guardian";accepted=false }
    LaunchedEffect(api,retry) {
        loading=true; preference=null;profile=null;resetForm()
        val result=api.load()
        if(result is ProfileResponse.Verified && controller.verifiedSession()?.userId==owner) {
            profile=result.profile
            preference=api.whatsappPreference()
        }
        loading=false
    }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text(ksolText("Optional invitations and updates","वैकल्पिक निमंत्रण एवं अपडेट"),style=MaterialTheme.typography.titleMedium)
            Text(ksolText("Your choice does not affect access to lessons or tests. KSOL does not automatically join you to WhatsApp groups.",
                "आपके चयन से अध्ययन सामग्री या टेस्ट की पहुँच प्रभावित नहीं होगी। KSOL आपको स्वतः WhatsApp समूह में नहीं जोड़ता।"),style=MaterialTheme.typography.bodySmall)
            if(loading || busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            val p=profile
            val saved=preference
            if(!loading && (p==null || saved==null)) {
                Text(ksolText("Consent status could not be verified.","सहमति की स्थिति सत्यापित नहीं हुई।"))
                OutlinedButton(onClick={retry++},enabled=!busy) { Text(ksolText("Refresh","रिफ्रेश")) }
            } else if(p!=null && saved!=null) {
                Text(if(saved.optedIn) ksolText("Opted in","सहमति दी गई है") else ksolText("Not opted in","सहमति नहीं दी गई है"))
                saved.maskedMobile?.let { Text(it,style=MaterialTheme.typography.titleMedium) }
                if(!form && !busy) {
                    OutlinedButton(onClick={status="";resetForm();form=true},modifier=Modifier.fillMaxWidth()) {
                        Text(if(saved.optedIn) ksolText("Change contact","संपर्क बदलें") else ksolText("Opt in","सहमति दें"))
                    }
                    if(saved.optedIn) TextButton(onClick={withdraw=true}) { Text(ksolText("Withdraw consent","सहमति वापस लें")) }
                }
                if(form) {
                    Text(ksolText("Adult or parent/guardian contact only. The mobile number is not OTP verified.",
                        "केवल वयस्क अथवा अभिभावक का संपर्क। मोबाइल नंबर OTP से सत्यापित नहीं है।"))
                    Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                        FilterChip(kind=="guardian",{kind="guardian";accepted=false},label={Text(ksolText("Guardian","अभिभावक"))},enabled=!busy)
                        if(p.category!="school") FilterChip(kind=="adult_self",{kind="adult_self";accepted=false},label={Text(ksolText("Adult self","स्वयं वयस्क"))},enabled=!busy)
                    }
                    OutlinedTextField(mobile,{mobile=it.filter(Char::isDigit).take(10);accepted=false},
                        label={Text(ksolText("Indian mobile (+91)","भारतीय मोबाइल (+91)"))},
                        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Phone),singleLine=true,enabled=!busy,modifier=Modifier.fillMaxWidth())
                    Row {
                        Checkbox(accepted,{accepted=it},enabled=!busy)
                        Text(ksolText("The adult contact owner explicitly consents to optional KSOL WhatsApp invitations.",
                            "वयस्क संपर्क स्वामी KSOL के वैकल्पिक WhatsApp निमंत्रणों के लिए स्पष्ट सहमति देता है।"))
                    }
                    Button(enabled=!busy&&accepted&&Regex("^[6-9][0-9]{9}$").matches(mobile),modifier=Modifier.fillMaxWidth(),onClick={
                        busy=true;status=""
                        val submitted=mobile; val contactKind=kind
                        resetForm()
                        scope.launch {
                            try {
                                val confirmed=if(controller.verifiedSession()?.userId==owner)
                                    api.saveWhatsApp(p,submitted,contactKind,true) else null
                                preference=if(controller.verifiedSession()?.userId==owner) confirmed else null
                                status=if(preference!=null) "saved" else "unknown"
                            } finally { busy=false }
                        }
                    }) { Text(ksolText("Save consent","सहमति सुरक्षित करें")) }
                    TextButton(onClick={resetForm()},enabled=!busy) { Text(ksolText("Cancel","रद्द करें")) }
                }
                if(withdraw) AlertDialog(onDismissRequest={withdraw=false},
                    title={Text(ksolText("Withdraw WhatsApp consent?","WhatsApp सहमति वापस लें?"))},
                    text={Text(ksolText("The separate WhatsApp contact will be removed. Essential registration contact remains. Leave any joined group separately.",
                        "अलग WhatsApp संपर्क हटेगा। आवश्यक पंजीकरण संपर्क सुरक्षित रहेगा। जुड़े समूह से अलग से निकलें।"))},
                    confirmButton={TextButton(onClick={
                        withdraw=false;busy=true;status=""
                        scope.launch {
                            try {
                                val confirmed=if(controller.verifiedSession()?.userId==owner) api.saveWhatsApp(p,null,null,false) else null
                                preference=if(controller.verifiedSession()?.userId==owner) confirmed else null
                                status=if(preference!=null) "withdrawn" else "unknown"
                            } finally { busy=false }
                        }
                    }) { Text(ksolText("Withdraw","वापस लें")) }},
                    dismissButton={TextButton(onClick={withdraw=false}) { Text(ksolText("Cancel","रद्द करें")) }})
            }
            if(status.isNotEmpty()) Text(when(status) {
                "saved" -> ksolText("Consent confirmed by server.","सर्वर ने सहमति की पुष्टि की।")
                "withdrawn" -> ksolText("Withdrawal confirmed.","सहमति वापस लेने की पुष्टि हुई।")
                else -> ksolText("Change not confirmed. Refresh before retrying.","बदलाव की पुष्टि नहीं हुई। पुनः प्रयास से पहले रिफ्रेश करें।")
            },style=MaterialTheme.typography.bodySmall)
        }
    }
}
