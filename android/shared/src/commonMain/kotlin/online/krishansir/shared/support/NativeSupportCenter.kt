package online.krishansir.shared.support

import online.krishansir.shared.LocalKsolLanguage

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalUriHandler
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.auth.StudentSessionController
import online.krishansir.shared.auth.StudentSessionState
import online.krishansir.shared.auth.VerifiedStudentSession

@Composable
internal fun NativeSupportCenter(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession) -> StudentSupportClient)?, login: () -> Unit, supportReceiptsEnabled:Boolean=false) {
    val languageState = LocalKsolLanguage.current
    val hindi = languageState.value == "hi"
    fun tr(en: String, hi: String) = if(hindi) hi else en
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!hindi, { languageState.value = "en" }, label = { Text("English") })
        FilterChip(hindi, { languageState.value = "hi" }, label = { Text("हिंदी") })
    }
    Text(tr("Student Help Desk","विद्यार्थी सहायता केंद्र"), style = MaterialTheme.typography.titleLarge)
    Text(tr("For learning materials, tests, accounts or technical issues.","अध्ययन सामग्री, परीक्षा, खाते या तकनीकी समस्याओं के लिए सहायता।"))
    if(controller != null && factory != null) {
        val state by controller.state.collectAsState()
        var owner by remember(controller,state) { mutableStateOf<String?>(null) }
        LaunchedEffect(controller,state) {
            while(state == StudentSessionState.SignedIn) {
                owner = controller.verifiedSession()?.userId
                delay(500L)
            }
            owner = null
        }
        val currentOwner = owner
        if(state == StudentSessionState.SignedIn && currentOwner != null) {
            key(currentOwner) { TicketWorkspace(controller,factory,currentOwner,hindi,supportReceiptsEnabled) }
        } else {
            Text(tr("Sign in to submit and track your own requests.","अपना सहायता अनुरोध दर्ज करने और उसकी स्थिति देखने के लिए लॉगिन करें।"))
            Button(onClick = login) { Text(tr("Student login","विद्यार्थी लॉगिन")) }
        }
    } else Text(tr("Ticket service is not connected in this build.","इस बिल्ड में टिकट सेवा उपलब्ध नहीं है।"))
    HorizontalDivider()
    Text(tr("Support contact","सहायता संपर्क"), style = MaterialTheme.typography.titleMedium)
    Text("krishansir.online@gmail.com")
    val uri = LocalUriHandler.current
    var emailError by remember { mutableStateOf(false) }
    TextButton(onClick = { emailError = runCatching { uri.openUri("mailto:krishansir.online@gmail.com") }.isFailure }) {
        Text(tr("Open email app","ईमेल ऐप खोलें"))
    }
    if(emailError) Text(tr("Email app unavailable.","ईमेल ऐप उपलब्ध नहीं है।"))
}

@Composable
private fun TicketWorkspace(controller: StudentSessionController, factory: (VerifiedStudentSession) -> StudentSupportClient,
    owner: String, hindi: Boolean, supportReceiptsEnabled:Boolean) {
    fun tr(en: String, hi: String) = if(hindi) hi else en
    fun categoryLabel(value: String) = when(value) {
        "academic" -> tr("Academic","शैक्षणिक")
        "exam" -> tr("Examination","परीक्षा")
        "account" -> tr("Account","खाता")
        "technical" -> tr("Technical","तकनीकी")
        else -> tr("Other","अन्य")
    }
    fun statusLabel(value: String) = when(value) {
        "open" -> tr("Open","लंबित")
        "in_progress" -> tr("In progress","कार्यवाही जारी")
        "resolved" -> tr("Resolved","समाधान हुआ")
        else -> value
    }
    var category by remember { mutableStateOf("academic") }
    var subject by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var menu by remember { mutableStateOf(false) }
    var offset by remember { mutableStateOf(0) }
    var refresh by remember { mutableStateOf(0) }
    var tickets by remember { mutableStateOf<List<SupportTicket>?>(null) }
    var loading by remember { mutableStateOf(true) }
    var submitting by remember { mutableStateOf(false) }
    var reference by remember { mutableStateOf<String?>(null) }
    var uncertain by remember { mutableStateOf(false) }
    var openConversation by remember(owner) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    suspend fun <T> withApi(block: suspend (StudentSupportClient)->T): T? {
        val current = controller.verifiedSession()?.takeIf { it.userId == owner && !it.isExpired() } ?: return null
        val api = factory(current)
        return try { block(api) } finally { api.close() }
    }
    LaunchedEffect(offset,refresh,submitting) {
        if(submitting) return@LaunchedEffect
        loading = true
        tickets = null
        tickets = withApi { it.history(offset) }
        loading = false
    }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("New support request","नया सहायता अनुरोध"), style = MaterialTheme.typography.titleMedium)
            Text(tr("Your request and reply are stored with your account and visible to authorized support staff. Do not send passwords, OTPs, home addresses or private documents. Children should ask a parent or guardian for assistance.",
                "अनुरोध एवं उत्तर आपके खाते में सुरक्षित रहते हैं और अधिकृत सहायता कर्मचारी देख सकते हैं। पासवर्ड, OTP, घर का पता या निजी दस्तावेज न भेजें। बच्चे अभिभावक की सहायता लें।"), style = MaterialTheme.typography.bodySmall)
            Box {
                OutlinedButton(onClick = { menu = true }, enabled = !submitting) { Text(categoryLabel(category)) }
                DropdownMenu(menu,onDismissRequest = { menu = false }) {
                    ticketCategories.forEach { item ->
                        DropdownMenuItem(text = { Text(categoryLabel(item)) },onClick = { category = item; menu = false })
                    }
                }
            }
            OutlinedTextField(subject,{ subject = it.take(120) }, modifier = Modifier.fillMaxWidth(),
                label = { Text(tr("Subject","विषय")) }, singleLine = true, enabled = !submitting)
            OutlinedTextField(message,{ message = it.take(2000) }, modifier = Modifier.fillMaxWidth(),
                label = { Text(tr("Describe the issue","समस्या का विवरण")) }, minLines = 3, maxLines = 7,
                enabled = !submitting)
            Button(onClick = {
                submitting = true; uncertain = false; reference = null
                scope.launch {
                    try {
                        val saved = withApi { it.submit(category,subject,message) }
                        if(saved != null) { reference = saved.id; subject = ""; message = ""; offset = 0 }
                        else uncertain = true
                    } finally { submitting = false; refresh++ }
                }
            }, enabled = !submitting && !loading && tickets != null && !uncertain &&
                subject.trim().length >= 3 && message.trim().length >= 5, modifier = Modifier.fillMaxWidth()) {
                Text(if(submitting) tr("Submitting…","भेज रहे हैं…") else tr("Submit request","अनुरोध भेजें"))
            }
            reference?.let { Text(tr("Request saved. Reference: ","अनुरोध दर्ज हुआ। संदर्भ: ")+it, color = MaterialTheme.colorScheme.primary) }
            if(uncertain) {
                Text(tr("Submission not confirmed. Check your ticket list before sending again.","अनुरोध की पुष्टि नहीं हुई। दोबारा भेजने से पहले टिकट सूची देखें।"), color = MaterialTheme.colorScheme.error)
                TextButton(onClick = { uncertain = false; refresh++ }) { Text(tr("I checked; enable retry","सूची देख ली; पुनः प्रयास करें")) }
            }
        }
    }
    Text(tr("My support requests","मेरे सहायता अनुरोध"),style = MaterialTheme.typography.titleLarge)
    TextButton(onClick = { refresh++ },enabled = !loading && !submitting) { Text(tr("Refresh","रिफ्रेश")) }
    if(loading) CircularProgressIndicator()
    else if(tickets == null) Text(tr("Ticket service unavailable. Refresh to retry.","टिकट सेवा उपलब्ध नहीं है। पुनः प्रयास करें।"))
    else {
        val rows = tickets.orEmpty()
        if(rows.isEmpty()) Text(tr("No requests on this page.","इस पृष्ठ पर कोई अनुरोध नहीं है।"))
        rows.forEach { item ->
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(item.subject,style = MaterialTheme.typography.titleMedium)
                    Text(categoryLabel(item.category)+" · "+statusLabel(item.status),style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary)
                    Text(item.createdAt,style = MaterialTheme.typography.labelSmall)
                    Text(item.message)
                    if(item.reply.isNotBlank()) {
                        HorizontalDivider()
                        Text(tr("Latest support reply","सहायता केंद्र का नवीनतम उत्तर"),style = MaterialTheme.typography.titleSmall)
                        Text(item.reply)
                        Text(item.updatedAt,style = MaterialTheme.typography.labelSmall)
                    }
                    Text(tr("Reference: ","संदर्भ: ")+item.id,style = MaterialTheme.typography.labelSmall)
                    TextButton(onClick={openConversation=if(openConversation==item.id)null else item.id}) {
                        Text(if(openConversation==item.id)tr("Hide conversation","बातचीत छिपाएँ")else tr("Open conversation","बातचीत खोलें"))
                    }
                    if(openConversation==item.id) TicketConversation(controller,factory,owner,item,hindi,supportReceiptsEnabled)
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(enabled = offset > 0 && !submitting,onClick = { offset -= 20 }) { Text(tr("Previous","पिछला")) }
            TextButton(enabled = rows.size == 20 && offset < 10000 && !submitting,onClick = { offset += 20 }) { Text(tr("Next","अगला")) }
        }
    }
}


@Composable
private fun TicketConversation(
    controller:StudentSessionController,
    factory:(VerifiedStudentSession)->StudentSupportClient,
    owner:String,
    ticket:SupportTicket,
    hindi:Boolean,
    supportReceiptsEnabled:Boolean
) {
    fun tr(en:String,hi:String)=if(hindi)hi else en
    val scope=rememberCoroutineScope()
    var rows by remember(ticket.id,owner){mutableStateOf<List<SupportTicketMessage>?>(null)}
    var body by remember(ticket.id,owner){mutableStateOf("")}
    var busy by remember(ticket.id,owner){mutableStateOf(false)}
    var refresh by remember(ticket.id,owner){mutableIntStateOf(0)}
    var error by remember(ticket.id,owner){mutableStateOf("")}
    suspend fun <T> withApi(block:suspend (StudentSupportClient)->T):T? {
        val session=controller.verifiedSession()?.takeIf{it.userId==owner&&!it.isExpired()}?:return null
        val api=factory(session)
        return try{block(api)}finally{api.close()}
    }
    LaunchedEffect(ticket.id,owner,refresh) {
        busy=true;error=""
        val loaded=withApi{it.messages(ticket.id)}
        if(loaded==null) {
            rows=null
            error=tr("Conversation unavailable. Refresh to retry.","बातचीत उपलब्ध नहीं है। पुनः प्रयास करें।")
        } else {
            rows=loaded
            if(supportReceiptsEnabled) {
                val unread=loaded.filter{it.senderId!=owner}.map{it.id}
                if(unread.isNotEmpty()) {
                    val marked=withApi{it.markRead(ticket.id,unread)}==true
                    if(!marked) error=tr("Messages loaded, but read status was not confirmed.","संदेश लोड हुए, लेकिन पढ़ने की पुष्टि नहीं हुई।")
                }
            }
        }
        busy=false
    }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(7.dp)) {
            Text(tr("Conversation","बातचीत"),style=MaterialTheme.typography.titleMedium)
            Text(tr("Original request","मूल अनुरोध")+": "+ticket.message,style=MaterialTheme.typography.bodySmall)
            if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            if(error.isNotBlank()) Text(error,color=MaterialTheme.colorScheme.error,style=MaterialTheme.typography.bodySmall)
            val messages=rows
            if(!busy&&messages!=null) {
                if(messages.isEmpty()) Text(tr("No follow-up messages yet.","अभी कोई जवाबी संदेश नहीं है।"))
                messages.forEach { message ->
                    Surface(
                        shape=MaterialTheme.shapes.medium,
                        color=if(message.senderId==owner)MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                        modifier=Modifier.fillMaxWidth()
                    ) {
                        Column(Modifier.padding(9.dp),verticalArrangement=Arrangement.spacedBy(3.dp)) {
                            Text(if(message.senderId==owner)tr("You","आप")else tr("Support team","सहायता टीम"),
                                style=MaterialTheme.typography.labelMedium)
                            Text(message.body,style=MaterialTheme.typography.bodyMedium)
                            Text(message.createdAt,style=MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
            TextButton(onClick={refresh++},enabled=!busy){Text(tr("Refresh conversation","बातचीत रिफ्रेश करें"))}
            if(ticket.status!="resolved") {
                OutlinedTextField(
                    value=body,onValueChange={body=it.take(2000)},
                    modifier=Modifier.fillMaxWidth(),minLines=2,maxLines=5,
                    label={Text(tr("Write a follow-up","जवाबी संदेश लिखें"))},
                    enabled=!busy
                )
                Button(onClick={
                    val outgoing=body.trim()
                    if(outgoing.isNotEmpty()) {
                        busy=true;error=""
                        scope.launch {
                            val saved=withApi{it.sendMessage(ticket.id,outgoing)}
                            if(saved!=null) {
                                body=""
                                rows=(rows.orEmpty()+saved)
                            } else {
                                error=tr("Message not confirmed. Refresh before retrying.","संदेश की पुष्टि नहीं हुई। दोबारा भेजने से पहले रिफ्रेश करें।")
                            }
                            busy=false
                        }
                    }
                },enabled=!busy&&body.trim().isNotEmpty(),modifier=Modifier.fillMaxWidth()) {
                    Text(if(busy)tr("Sending…","भेज रहे हैं…")else tr("Send message","संदेश भेजें"))
                }
            } else Text(tr("This ticket is resolved. Follow-up messages are closed.","यह टिकट हल हो चुका है। नए संदेश बंद हैं।"),
                style=MaterialTheme.typography.bodySmall)
        }
    }
}
