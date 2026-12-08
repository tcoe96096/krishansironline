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
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import online.krishansir.shared.KsolSpace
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
            var filter by remember(profile.employeeId) { mutableStateOf("All") }
            val school = profile.scopes.filterNot { it.classLevel.startsWith("exam:") }
            val exams = profile.scopes.filter { it.classLevel.startsWith("exam:") }
            Surface(color = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                shape = MaterialTheme.shapes.large, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                    Text("KSOL FACULTY WORKSPACE", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.md)) {
                        key(current) { PrivateTeacherPhoto(controller) }
                        Column(Modifier.weight(1f)) {
                            Text(profile.displayName,style=MaterialTheme.typography.titleLarge)
                            Text("Employee ID: "+profile.employeeId, style=MaterialTheme.typography.bodySmall)
                            Text("Approved teacher", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                TeacherMetric("Classes", school.map { it.classLevel }.distinct().size, Modifier.weight(1f)) { filter = "School" }
                TeacherMetric("Exams", exams.map { it.classLevel }.distinct().size, Modifier.weight(1f)) { filter = "Exams" }
                TeacherMetric("Assignments", profile.scopes.size, Modifier.weight(1f)) { filter = "All" }
            }
            Text("Approved assignments",style=MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("All", "School", "Exams").forEach { option ->
                    FilterChip(selected = filter == option, onClick = { filter = option }, label = { Text(option) })
                }
            }
            val visible = when(filter) { "School" -> school; "Exams" -> exams; else -> profile.scopes }
            if(visible.isEmpty()) Text("No active assignments in this category.")
            visible.groupBy { it.classLevel }.forEach { (level, assignments) ->
                OutlinedCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(if (level.startsWith("exam:")) "Exam · " + level.removePrefix("exam:").replace('-', ' ') else "Class $level",
                            style = MaterialTheme.typography.titleMedium)
                        assignments.groupBy { it.subject }.forEach { (subject, works) ->
                            Text(subject, fontWeight = FontWeight.SemiBold)
                            works.forEach { assignment ->
                                val label = when(assignment.workType) {
                                    "materials.draft" -> "Prepare study material"
                                    "materials.review" -> "Review study material"
                                    "assessment.draft" -> "Prepare assessments"
                                    "result.review" -> "Review results"
                                    else -> assignment.workType
                                }
                                Text("• $label", style=MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
            Text("Read-only approved assignments. Exam labels are shown from server scope IDs. Work permissions and current exam names are enforced by the official website.",
                style=MaterialTheme.typography.bodySmall)
            if (profile.scopes.any { it.workType in setOf("materials.draft", "assessment.draft") }) {
                // Remove any previous summary whenever approval is refreshed or account changes.
                key(current) { TeacherWorkProgressPanel(controller) }
            }
            TeacherWorkLinks(
                materials = profile.scopes.any { it.workType == "materials.draft" },
                tests = profile.scopes.any { it.workType == "assessment.draft" }
            )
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
private fun TeacherWorkProgressPanel(controller: TeacherSessionController) {
    var progress by remember { mutableStateOf<TeacherWorkProgress?>(null) }
    var requested by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            Text("My academic work", style = MaterialTheme.typography.titleMedium)
            Text("Read-only counts of your own server-visible drafts and review records.", style = MaterialTheme.typography.bodySmall)
            if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            else if (requested && progress == null) Text("Work progress unavailable or not authorized. Use the website to verify.")
            progress?.let { summary ->
                if (summary.materials == null && summary.assessments == null) Text("No enabled draft workspace.")
                listOf("Study material" to summary.materials, "Online tests" to summary.assessments).forEach { (label, counts) ->
                    if (counts != null) {
                        Text(label, fontWeight = FontWeight.SemiBold)
                        Text("Drafts: " + counts.drafts + " · Pending: " + counts.pending)
                        Text("Approved: " + counts.approved + " · Rejected: " + counts.rejected)
                    }
                }
            }
            OutlinedButton(enabled = !loading, modifier = Modifier.fillMaxWidth(), onClick = {
                requested = true
                progress = null
                loading = true
                scope.launch {
                    try { progress = controller.workProgress() } finally { loading = false }
                }
            }) { Text(if (loading) "Checking…" else "Refresh work progress") }
            Text("Counts reset when authorization refreshes. Edit or submit through the official website.", style = MaterialTheme.typography.labelSmall)
        }
    }
}

@Composable
private fun TeacherMetric(label: String, count: Int, modifier: Modifier, select: () -> Unit) {
    OutlinedCard(onClick = select, modifier = modifier) {
        Column(Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(count.toString(), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.labelSmall)
        }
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
