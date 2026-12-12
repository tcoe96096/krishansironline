package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.ksolText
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
        var editMode by remember { mutableStateOf<String?>(null) }
        LaunchedEffect(api,refresh,editMode) {
            if(editMode != null) return@LaunchedEffect
            result = null
            while (!current.isExpired()) {
                result = api.load()
                delay(60000L)
            }
            result = null
        }
        OutlinedCard(Modifier.fillMaxWidth(), colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(KsolSpace.lg),verticalArrangement=Arrangement.spacedBy(KsolSpace.sm)) {
                Text(ksolText("MY ACCOUNT","मेरा खाता"),style=MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.Bold)
                Text(ksolText("Student profile","विद्यार्थी प्रोफ़ाइल"),style=MaterialTheme.typography.titleLarge)
                when(val response=result) {
                    null -> CircularProgressIndicator()
                    ProfileResponse.Denied -> Text(ksolText("Account access could not be confirmed.","खाते की पहुँच सत्यापित नहीं हो सकी।"))
                    ProfileResponse.Unavailable -> Text(ksolText("Profile unavailable. Refresh to retry.","प्रोफ़ाइल उपलब्ध नहीं है। पुनः प्रयास करें।"))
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
                                if(openClass != null) Button(onClick={openClass(level)},modifier=Modifier.fillMaxWidth()) { Text(ksolText("Open my class study materials","मेरी कक्षा की अध्ययन सामग्री खोलें")) }
                            }
                            p.school?.let { Text("School: "+it) }
                            p.board?.let { Text("Board: "+it) }
                        }
                        if(p.category=="competitive" && p.exams.isNotEmpty()) Text("Exams: "+p.exams.joinToString(", "))
                        p.state?.let { Text("State: "+it) }
                        p.district?.let { Text("District: "+it) }
                        OutlinedButton(onClick={editMode="region"},enabled=p.updatedAt!=null,modifier=Modifier.fillMaxWidth()) {
                            Text(ksolText("Edit state and district","राज्य एवं जिला बदलें"))
                        }
                        if(p.category=="competitive") OutlinedButton(onClick={editMode="exams"},enabled=p.updatedAt!=null,modifier=Modifier.fillMaxWidth()) {
                            Text(ksolText("Edit target exams","लक्षित परीक्षाएँ बदलें"))
                        }
                        editMode?.let { mode ->
                            key(mode,p.updatedAt) { NativeProfileEditor(mode,p,api,controller,current.userId) {
                                editMode=null; refresh++
                            } }
                        }
                        TextButton(onClick={
                            openFailed=runCatching { browser.openUri("https://krishansir.online/student-dashboard/?panel=settings") }.isFailure
                        }, modifier = Modifier.fillMaxWidth()) { Text(ksolText("Other settings on website","अन्य सेटिंग्स वेबसाइट पर")) }
                        if(openFailed) Text(ksolText("Could not open settings.","सेटिंग्स नहीं खुल सकीं।"))
                        Text(ksolText("Existing website eligibility rules apply. This profile refreshes every minute while open.","वेबसाइट के मौजूदा पात्रता नियम लागू हैं। प्रोफ़ाइल हर मिनट अपडेट होती है।"),style=MaterialTheme.typography.labelSmall)
                    }
                }
                TextButton(onClick={refresh++}) { Text(ksolText("Refresh profile","प्रोफ़ाइल रिफ्रेश करें")) }
                Text(ksolText("Only server-authorized profile fields can be edited.","केवल सर्वर से अनुमत प्रोफ़ाइल विवरण बदल सकते हैं।"),style=MaterialTheme.typography.labelSmall)
            }
        }
    }
}
