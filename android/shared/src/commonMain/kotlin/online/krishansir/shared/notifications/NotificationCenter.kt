package online.krishansir.shared.notifications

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
    var language by remember { mutableStateOf("en") }
    var unreadOnly by remember { mutableStateOf(false) }
    var opened by remember { mutableStateOf<String?>(null) }
    var marking by remember { mutableStateOf(false) }
    var receiptError by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(api,refresh) { response = null; opened = null; receiptError = false; response = api.load() }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected = language=="en",onClick = { language="en" },label = { Text("English") })
        FilterChip(selected = language=="hi",onClick = { language="hi" },label = { Text("हिंदी") })
        OutlinedButton(onClick = { refresh++ }, enabled = !marking) { Text("Refresh") }
    }
    fun localized(value: Map<String,String>) = value[language]?.takeIf { it.isNotBlank() }
        ?: value.values.firstOrNull { it.isNotBlank() }.orEmpty()
    if(receiptError) Text("Read status could not be saved. Reopen the notification to retry.",color = MaterialTheme.colorScheme.error)
    when(val result = response) {
        null -> CircularProgressIndicator()
        NoticeResponse.Unavailable -> Text("Notifications unavailable. Refresh to retry.")
        is NoticeResponse.Loaded -> {
            Text("Latest "+result.items.size+" · "+result.items.count { !it.read }+" unread")
            FilterChip(selected = unreadOnly,onClick = { unreadOnly = !unreadOnly },label = { Text("Unread only") })
            val items = result.items.filter { !unreadOnly || !it.read }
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
