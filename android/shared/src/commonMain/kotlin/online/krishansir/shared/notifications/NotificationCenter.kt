package online.krishansir.shared.notifications

import online.krishansir.shared.LocalKsolLanguage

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
    factory: ((VerifiedStudentSession) -> StudentNotificationClient)?, login: () -> Unit) {
    if(controller == null || factory == null) {
        Text("Live student notifications are not connected in this build.")
        Text("Test, study material and announcement updates will appear here when enabled.")
        OutlinedButton(onClick = login) { Text("Student portal") }
        return
    }
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session = null
        if(state == StudentSessionState.SignedIn) {
            session = controller.verifiedSession()
            while(controller.hasUnexpiredSession()) delay(500L)
            session = null
        }
    }
    val current = session
    if(state != StudentSessionState.SignedIn || current == null || current.isExpired()) {
        Text("Sign in to read your notifications.")
        OutlinedButton(onClick = login) { Text("Student login") }
        return
    }
    key(current) {
        val api = remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        Inbox(api)
    }
}
@Composable
private fun Inbox(api: StudentNotificationClient) {
    var response by remember { mutableStateOf<NoticeResponse?>(null) }
    var refresh by remember { mutableStateOf(0) }
    var language by LocalKsolLanguage.current
    var unreadOnly by remember { mutableStateOf(false) }
    var sourceFilter by remember { mutableStateOf("all") }
    var sourceMenu by remember { mutableStateOf(false) }
    val categories = linkedMapOf("all" to "All updates", "test" to "Online tests",
        "material" to "Study material", "question" to "Practice questions",
        "announcements" to "Announcements")
    var opened by remember { mutableStateOf<String?>(null) }
    var marking by remember { mutableStateOf(false) }
    var receiptError by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    // Cancel an in-flight read before recording a receipt; reload after the write.
    LaunchedEffect(api,refresh,marking) {
        if (marking) return@LaunchedEffect
        while (true) {
            val latest = api.load()
            response = latest
            if (latest !is NoticeResponse.Loaded || latest.items.none { it.id == opened }) opened = null
            delay(60000L)
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected = language=="en",onClick = { language="en" },label = { Text("English") })
        FilterChip(selected = language=="hi",onClick = { language="hi" },label = { Text("हिंदी") })
        OutlinedButton(onClick = { refresh++ }, enabled = !marking) { Text("Refresh") }
    }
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
    Text("Inbox refreshes every minute while open. Device push alerts are not active.",style = MaterialTheme.typography.labelSmall)
    fun localized(value: Map<String,String>) = value[language]?.takeIf { it.isNotBlank() }
        ?: value.values.firstOrNull { it.isNotBlank() }.orEmpty()
    if(receiptError) Text("Read status could not be saved. Reopen the notification to retry.",color = MaterialTheme.colorScheme.error)
    when(val result = response) {
        null -> CircularProgressIndicator()
        NoticeResponse.Unavailable -> Text("Notifications unavailable. Refresh to retry.")
        is NoticeResponse.Loaded -> {
            Text("Latest "+result.items.size+" · "+result.items.count { !it.read }+" unread in this list")
            FilterChip(selected = unreadOnly,onClick = { unreadOnly = !unreadOnly },label = { Text("Unread only") })
            val items = result.items.filter {
                val matches = sourceFilter == "all" || it.source == sourceFilter ||
                    (sourceFilter == "announcements" && it.source in setOf("manual","notice"))
                matches && (!unreadOnly || !it.read || it.id == opened)
            }
            if(items.isEmpty()) Text("No notifications to display.")
            items.forEach { item ->
                ElevatedCard(onClick = {
                    val opening = opened != item.id
                    opened = if(opening) item.id else null
                    if(opening && !item.read && !marking) {
                        marking = true; receiptError = false
                        scope.launch {
                            try {
                                if(api.markRead(item.id)) {
                                    val latest = response as? NoticeResponse.Loaded
                                    if(latest != null) response = NoticeResponse.Loaded(latest.items.map { row ->
                                        if(row.id == item.id) row.copy(read = true) else row
                                    })
                                } else receiptError = true
                            } finally { marking = false }
                        }
                    }
                },enabled = !marking,modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(localized(item.title).ifBlank { "Update" },style = MaterialTheme.typography.titleMedium)
                        Text(item.source+" · "+item.priority+if(item.read) " · Read" else " · NEW",
                            color = if(item.priority=="urgent") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                        Text(item.publishedAt,style = MaterialTheme.typography.labelSmall)
                        if(opened==item.id) Text(localized(item.body))
                    }
                }
            }
            Text("Read status is updated only after server confirmation.",style = MaterialTheme.typography.labelSmall)
        }
    }
}
