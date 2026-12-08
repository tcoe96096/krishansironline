package online.krishansir.shared.auth

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.decodeToImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.WebsiteResourceLink

@Composable
internal fun TeacherPortal(controller: TeacherSessionController?, browser: GoogleBrowserHandoff? = null) {
    if(controller == null) {
        Text("Teacher login is not connected in this development build.")
        Text("Google identity and KSOL teacher approval are checked separately.")
        return
    }
    val state by controller.state.collectAsState()
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var browserFailed by remember { mutableStateOf(false) }
    LaunchedEffect(controller,state is TeacherSessionState.Approved) {
        if(state is TeacherSessionState.Approved) {
            while(controller.hasSession()) { delay(1000L) }
        }
    }
    LaunchedEffect(controller, state is TeacherSessionState.Approved) {
        if (state is TeacherSessionState.Approved) {
            while (true) {
                delay(60000L)
                if (!controller.refresh()) break
            }
        }
    }
    when(val current=state) {
        is TeacherSessionState.Approved -> {
            val profile = current.profile
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    key(current) { PrivateTeacherPhoto(controller) }
                    Text(profile.displayName,style=MaterialTheme.typography.titleLarge)
                    Text("Employee ID: "+profile.employeeId)
                    Text("Approved teacher")
                }
            }
            Text("Active assignments",style=MaterialTheme.typography.titleMedium)
            if(profile.scopes.isEmpty()) Text("No active assignments.")
            profile.scopes.forEach { assignment ->
                OutlinedCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(10.dp)) {
                        Text("Class "+assignment.classLevel+" · "+assignment.subject)
                        Text(assignment.workType,style=MaterialTheme.typography.labelSmall)
                    }
                }
            }
            Text("Assignments shown here are display-only. Use the website to manage approved school and competitive-exam work.")
            WebsiteResourceLink("Open teacher workspace", "https://krishansir.online/teacher-dashboard/")
            OutlinedButton(enabled=!busy,onClick={
                busy=true
                scope.launch { try { controller.refresh() } finally { busy=false } }
            }) { Text("Refresh authorization") }
            OutlinedButton(enabled=!busy,onClick={
                busy=true
                scope.launch { try { controller.signOut() } finally { busy=false } }
            }) { Text("Sign out") }
        }
        TeacherSessionState.Waiting -> Text("Waiting for verified Google callback.")
        TeacherSessionState.Busy -> CircularProgressIndicator()
        TeacherSessionState.Denied -> Text("Teacher access not approved.")
        TeacherSessionState.Unavailable -> Text("Teacher verification unavailable.")
        TeacherSessionState.SignedOut -> Text(if(browser == null) "Google sign-in is not enabled in this build." else "Use your verified Google account.")
    }
    if (state !is TeacherSessionState.Approved) {
        WebsiteResourceLink("Check approval or continue on website", "https://krishansir.online/teacher-dashboard/")
    }
    if(browser != null && state !is TeacherSessionState.Approved && state != TeacherSessionState.Waiting && state != TeacherSessionState.Busy) {
        Button(enabled=!busy,modifier=Modifier.fillMaxWidth(),onClick={
            busy=true; browserFailed=false
            scope.launch {
                try { browserFailed = !controller.signInWithBrowser(browser) }
                finally { busy=false }
            }
        }) { Text("Continue with Google") }
        if(browserFailed) Text("Sign-in was not completed.",style=MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun PrivateTeacherPhoto(controller: TeacherSessionController) {
    var image by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(controller) {
        val bytes=controller.ownPhoto() ?: return@LaunchedEffect
        try {
            image=withContext(Dispatchers.Default) {
                runCatching { bytes.decodeToImageBitmap() }.getOrNull()?.takeIf { it.width in 1..1024 && it.height in 1..1024 }
            }
        } finally { bytes.fill(0) }
    }
    val photo=image
    if(photo!=null) Image(photo,"My private teacher registration photo",Modifier.size(96.dp),contentScale=ContentScale.Crop)
    else Text("Private photo unavailable or disabled.",style=MaterialTheme.typography.labelSmall)
}
