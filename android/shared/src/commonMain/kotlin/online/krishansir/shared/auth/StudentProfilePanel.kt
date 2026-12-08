package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import online.krishansir.shared.KsolSpace
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

@Composable
internal fun StudentProfilePanel(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession)->StudentProfileClient)?, openClass: ((String)->Unit)? = null) {
    if(controller==null || factory==null) return
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session=null
        if(state==StudentSessionState.SignedIn) {
            session=controller.verifiedSession()
            while(controller.hasUnexpiredSession()) delay(500L)
            session=null
        }
    }
    val current=session
    if(state!=StudentSessionState.SignedIn || current==null || current.isExpired()) return
    val browser=LocalUriHandler.current
    key(current) {
        val api=remember(current,factory) { factory(current) }
        DisposableEffect(api) { onDispose { api.close() } }
        var result by remember { mutableStateOf<ProfileResponse?>(null) }
        var refresh by remember { mutableStateOf(0) }
        var openFailed by remember { mutableStateOf(false) }
        LaunchedEffect(api,refresh) {
            result = null
            while (!current.isExpired()) {
                result = api.load()
                delay(60000L)
            }
            result = null
        }
        OutlinedCard(Modifier.fillMaxWidth(), colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(KsolSpace.lg),verticalArrangement=Arrangement.spacedBy(KsolSpace.sm)) {
                Text("MY ACCOUNT",style=MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
                Text("Student profile",style=MaterialTheme.typography.titleLarge)
                when(val response=result) {
                    null -> CircularProgressIndicator()
                    ProfileResponse.Denied -> Text("Account access could not be confirmed.")
                    ProfileResponse.Unavailable -> Text("Profile unavailable. Refresh to retry.")
                    is ProfileResponse.Verified -> {
                        val p=response.profile
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.md)) {
                            Surface(color = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer, shape = MaterialTheme.shapes.medium) {
                                Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                    Text(p.name.trim().firstOrNull()?.uppercase() ?: "S", style = MaterialTheme.typography.titleLarge)
                                }
                            }
                            Column(Modifier.weight(1f)) {
                                Text(p.name,style=MaterialTheme.typography.titleMedium)
                                Text(if (p.category == "school") "School student" else if (p.category == "competitive") "Competitive learner" else "Student", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        if(p.category=="school") {
                            p.classLevel?.let { level ->
                                Text("Class: "+level)
                                if(openClass != null) Button(onClick={openClass(level)},modifier=Modifier.fillMaxWidth()) { Text("Open my class study materials") }
                            }
                            p.school?.let { Text("School: "+it) }
                            p.board?.let { Text("Board: "+it) }
                        }
                        if(p.category=="competitive" && p.exams.isNotEmpty()) Text("Exams: "+p.exams.joinToString(", "))
                        p.state?.let { Text("State: "+it) }
                        p.district?.let { Text("District: "+it) }
                        OutlinedButton(onClick={
                            openFailed=runCatching { browser.openUri("https://krishansir.online/student-dashboard/?panel=settings") }.isFailure
                        }, modifier = Modifier.fillMaxWidth()) { Text("Manage profile settings on website") }
                        if(openFailed) Text("Could not open settings.")
                        Text("Existing website eligibility rules apply. This profile refreshes every minute while open.",style=MaterialTheme.typography.labelSmall)
                    }
                }
                TextButton(onClick={refresh++}) { Text("Refresh profile") }
                Text("Read-only verified profile.",style=MaterialTheme.typography.labelSmall)
            }
        }
    }
}
