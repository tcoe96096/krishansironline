package online.krishansir.shared.notifications

import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader
import online.krishansir.shared.LocalKsolLanguage
import online.krishansir.shared.ksolText
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.auth.*

@Composable
internal fun NotificationCenter(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession) -> StudentNotificationClient)?,
    openTest: (String)->Unit = {}, openStudy: ()->Unit = {}, onUnread: (Int?) -> Unit = {},
    catalog: PublicCatalogClient? = null, pages: StudyPageClient? = null, login: () -> Unit) {
    if(controller == null || factory == null) {
        Text(ksolText("Live notifications are unavailable in this build.","इस बिल्ड में लाइव सूचनाएँ उपलब्ध नहीं हैं।"))
        OutlinedButton(onClick = login) { Text(ksolText("Student portal","विद्यार्थी पोर्टल")) }
        return
    }
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session = null
        while(state == StudentSessionState.SignedIn) {
            session = controller.verifiedSession()
            if(session == null || session?.isExpired() == true) onUnread(null)
            delay(1000L)
        }
    }
    val current = session
    if(state != StudentSessionState.SignedIn || current == null || current.isExpired()) {
        Text(ksolText("Sign in to read your notifications.","सूचनाएँ पढ़ने के लिए लॉगिन करें।"))
        OutlinedButton(onClick = login) { Text(ksolText("Student login","विद्यार्थी लॉगिन")) }
        return
    }
    key(current.userId) {
        val api = remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        Inbox(api,openTest,openStudy,onUnread,catalog,pages) { controller.verifiedSession()?.userId==current.userId }
    }
}
@Composable
private fun Inbox(api: StudentNotificationClient,openTest:(String)->Unit,openStudy:()->Unit,onUnread:(Int?)->Unit,
    catalog: PublicCatalogClient?, pages: StudyPageClient?, stillOwner:suspend ()->Boolean) {
    var material by remember(api) { mutableStateOf<StudyItem?>(null) }
    if (pages != null) material?.let { item -> StudyReader(item, pages) { material = null } }
    var refresh by remember { mutableStateOf(0) }
    var offset by remember { mutableStateOf(0) }
    var response by remember(api,offset) { mutableStateOf<NoticeResponse?>(null) }
    var language by LocalKsolLanguage.current
    var unreadOnly by remember { mutableStateOf(false) }
    var urgentOnly by remember { mutableStateOf(false) }
    var search by remember { mutableStateOf("") }
    var sourceFilter by remember { mutableStateOf("all") }
    var sourceMenu by remember { mutableStateOf(false) }
    val categories = linkedMapOf("all" to ksolText("All updates","सभी अपडेट"), "test" to ksolText("Online tests","ऑनलाइन टेस्ट"),
        "material" to ksolText("Study material","अध्ययन सामग्री"), "question" to ksolText("Practice questions","अभ्यास प्रश्न"),
        "announcements" to ksolText("Announcements","घोषणाएँ"))
    var opened by remember { mutableStateOf<String?>(null) }
    var marking by remember { mutableStateOf(false) }
    var receiptError by remember { mutableStateOf(false) }
    var linkError by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(api,offset,refresh,marking) {
        if (marking) return@LaunchedEffect
        while (true) {
            val latest = api.load(offset)
            val owner = stillOwner()
            response = if(owner) latest else NoticeResponse.Unavailable
            if (!owner) {
                onUnread(null)
                return@LaunchedEffect
            }
            if (offset == 0) {
                onUnread((latest as? NoticeResponse.Loaded)?.items?.count { !it.read })
            }
            if (latest !is NoticeResponse.Loaded || latest.items.none { it.id == opened }) opened = null
            delay(60000L)
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected = language=="en",onClick = { language="en" },label = { Text("English") })
        FilterChip(selected = language=="hi",onClick = { language="hi" },label = { Text("हिंदी") })
        OutlinedButton(onClick = { linkError=false; refresh++ }, enabled = !marking) { Text(ksolText("Refresh","रिफ्रेश")) }
    }
    OutlinedTextField(search,{search=it.take(120)},label={Text(ksolText("Search this page","इस पृष्ठ पर खोजें"))},singleLine=true,modifier=Modifier.fillMaxWidth())
    Box {
        OutlinedButton(onClick = { sourceMenu = true }) { Text(categories.getValue(sourceFilter)) }
        DropdownMenu(expanded = sourceMenu, onDismissRequest = { sourceMenu = false }) {
            categories.forEach { (key,label) ->
                DropdownMenuItem(text = { Text(label) }, onClick = {
                    sourceFilter = key; opened = null; sourceMenu = false
                })
            }
        }
    }
    Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
        FilterChip(selected = unreadOnly,onClick = { unreadOnly = !unreadOnly },label = { Text(ksolText("Unread","अपठित")) })
        FilterChip(selected = urgentOnly,onClick = { urgentOnly = !urgentOnly },label = { Text(ksolText("Important / urgent","महत्त्वपूर्ण / आवश्यक")) })
    }
    Text(ksolText("Inbox refreshes every minute while open. Device push alerts are not active.","ऐप खुला रहने पर सूचनाएँ हर मिनट अपडेट होती हैं। डिवाइस पुश अलर्ट सक्रिय नहीं हैं।"),style = MaterialTheme.typography.labelSmall)
    fun localized(value: Map<String,String>) = value[language]?.takeIf { it.isNotBlank() }
        ?: value.values.firstOrNull { it.isNotBlank() }.orEmpty()
    if(receiptError) Text(ksolText("Read status not confirmed. Reopen to retry.","पढ़ने की स्थिति पुष्ट नहीं हुई। पुनः खोलें।"),color = MaterialTheme.colorScheme.error)
    if(linkError) Text(ksolText("Linked item unavailable. Refresh to retry.","संबंधित सामग्री या टेस्ट उपलब्ध नहीं है। रिफ्रेश करें।"),color=MaterialTheme.colorScheme.error)
    when(val result = response) {
        null -> LinearProgressIndicator(Modifier.fillMaxWidth())
        NoticeResponse.Unavailable -> Text(ksolText("Notifications unavailable. Refresh to retry.","सूचनाएँ उपलब्ध नहीं हैं। पुनः प्रयास करें।"))
        is NoticeResponse.Loaded -> {
            Text(ksolText("Page ","पृष्ठ ")+(offset/50+1)+" · "+result.items.count { !it.read }+ksolText(" unread on this page"," इस पृष्ठ पर अपठित"),style=MaterialTheme.typography.labelMedium)
            val term=search.trim()
            val items = result.items.filter {
                val matches = sourceFilter == "all" || it.source == sourceFilter ||
                    (sourceFilter == "announcements" && it.source in setOf("manual","notice"))
                val matchesText=term.isEmpty() || (it.title.values+it.body.values).any{value->value.contains(term,ignoreCase=true)}
                matches && matchesText && (!unreadOnly || !it.read || it.id == opened) && (!urgentOnly || it.priority!="normal")
            }
            if(items.isEmpty()) Text(ksolText("No matching notifications on this page.","इस पृष्ठ पर संबंधित सूचनाएँ नहीं हैं।"))
            items.forEach { item ->
                ElevatedCard(onClick = {
                    linkError=false
                    val opening = opened != item.id
                    opened = if(opening) item.id else null
                    if(opening && !item.read && !marking) {
                        marking = true; receiptError = false
                        scope.launch {
                            try {
                                if(stillOwner() && api.markRead(item.id) && stillOwner()) {
                                    val latest = response as? NoticeResponse.Loaded
                                    if(latest != null) {
                                        val updated = latest.items.map { row ->
                                            if(row.id == item.id) row.copy(read = true) else row
                                        }
                                        response = NoticeResponse.Loaded(updated)
                                        if(offset == 0) onUnread(updated.count { !it.read })
                                    }
                                } else receiptError = true
                            } finally { marking = false }
                        }
                    }
                },enabled = !marking,modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(localized(item.title).ifBlank { ksolText("Update","अपडेट") },style = MaterialTheme.typography.titleMedium)
                        val source=categories[if(item.source in setOf("manual","notice"))"announcements" else item.source].orEmpty()
                        val priority=when(item.priority) {
                            "urgent" -> ksolText("Urgent","आवश्यक")
                            "important" -> ksolText("Important","महत्त्वपूर्ण")
                            else -> ksolText("Normal","सामान्य")
                        }
                        Text(source+" · "+priority+if(item.read) ksolText(" · Read"," · पढ़ा") else " · NEW",
                            color = if(item.priority=="urgent") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                        Text(item.publishedAt,style = MaterialTheme.typography.labelSmall)
                        if(opened==item.id) {
                            Text(localized(item.body))
                            if(item.source=="test"&&item.sourceId!=null) OutlinedButton(enabled=!marking,onClick={
                                marking=true;linkError=false
                                scope.launch {
                                    try {
                                        val target=if(stillOwner())api.visibleTest(item)else null
                                        if(target!=null&&stillOwner())openTest(target)else linkError=true
                                    }finally{marking=false}
                                }
                            }){Text(ksolText("Open test in app","ऐप में टेस्ट खोलें"))}
                            if (item.source=="material" && item.sourceId!=null && catalog!=null && pages!=null) {
                                OutlinedButton(enabled=!marking,onClick={
                                    marking=true
                                    linkError=false
                                    scope.launch {
                                        try {
                                            val id = if (stillOwner()) api.visibleMaterial(item) else null
                                            val result = id?.let { catalog.publishedStudyItems(listOf(it)) }
                                            val selected = (result as? CatalogResult.Loaded)?.items?.singleOrNull()
                                            if (opened == item.id && stillOwner()) {
                                                if (selected != null && selected.id == id) material = selected
                                                else linkError = true
                                            }
                                        } finally { marking=false }
                                    }
                                }) { Text(ksolText("Open material in app","ऐप में सामग्री खोलें")) }
                            }
                            if(item.source=="material") TextButton(enabled=!marking,onClick=openStudy){
                                Text(ksolText("Browse study materials","अध्ययन सामग्री देखें"))
                            }
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
                TextButton(enabled=!marking&&offset>0,onClick={opened=null;offset-=50}){Text(ksolText("Previous","पिछला"))}
                TextButton(enabled=!marking&&result.items.size==50&&offset<100000,onClick={opened=null;offset+=50}){Text(ksolText("Next","अगला"))}
            }
            Text(ksolText("Read status syncs after server confirmation. Filters apply to this page.","सर्वर पुष्टि के बाद पढ़ने की स्थिति सिंक होती है। फ़िल्टर इस पृष्ठ पर लागू हैं।"),style = MaterialTheme.typography.labelSmall)
        }
    }
}
