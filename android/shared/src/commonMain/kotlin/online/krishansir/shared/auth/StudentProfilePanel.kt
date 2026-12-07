package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

@Composable
internal fun StudentProfilePanel(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession)->StudentProfileClient)?) {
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
        LaunchedEffect(api,refresh) { result=null; result=api.load() }
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                Text("My profile",style=MaterialTheme.typography.titleLarge)
                when(val response=result) {
                    null -> CircularProgressIndicator()
                    ProfileResponse.Denied -> Text("Account access could not be confirmed.")
                    ProfileResponse.Unavailable -> Text("Profile unavailable. Refresh to retry.")
                    is ProfileResponse.Verified -> {
                        val p=response.profile
                        Text(p.name,style=MaterialTheme.typography.titleMedium)
                        Text("Category: "+p.category)
                        if(p.category=="school") {
                            p.classLevel?.let { Text("Class: "+it) }
                            p.school?.let { Text("School: "+it) }
                            p.board?.let { Text("Board: "+it) }
                        }
                        if(p.category=="competitive" && p.exams.isNotEmpty()) Text("Exams: "+p.exams.joinToString(", "))
                        p.state?.let { Text("State: "+it) }
                        p.district?.let { Text("District: "+it) }
                        OutlinedButton(onClick={
                            openFailed=runCatching { browser.openUri("https://krishansir.online/student-dashboard/?panel=settings") }.isFailure
                        }) { Text("Manage profile settings on website") }
                        if(openFailed) Text("Could not open settings.")
                        Text("Existing website eligibility rules apply. Refresh here after changes.",style=MaterialTheme.typography.labelSmall)
                    }
                }
                TextButton(onClick={refresh++}) { Text("Refresh profile") }
                Text("Read-only verified profile.",style=MaterialTheme.typography.labelSmall)
            }
        }
    }
}
