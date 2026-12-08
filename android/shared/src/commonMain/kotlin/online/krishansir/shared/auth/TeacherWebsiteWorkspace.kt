package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import online.krishansir.shared.WebsiteResourceLink

/** Only trusted first-party entry links; never claim a browser session signs in the native app. */
@Composable
internal fun TeacherWebsiteWorkspace() {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text("KSOL Teacher Workspace",style=MaterialTheme.typography.titleLarge)
            Text("Use your authorized teacher Google account on the official website.")
            WebsiteResourceLink("Teacher login ↗", "https://krishansir.online/teacher-login/")
            WebsiteResourceLink("Open teacher dashboard ↗", "https://krishansir.online/teacher-dashboard/")
            WebsiteResourceLink("Register or complete teacher application ↗", "https://krishansir.online/teacher-registration/")
            Text("For school and competitive-exam assignments, use the website dashboard to see your current approval and edit permissions. Sign in there to continue.",style=MaterialTheme.typography.bodySmall)
            Text("Google verification and admin approval are separate. Employee ID, private photo, assigned classes, subjects, work and permissions remain controlled by the website.",style=MaterialTheme.typography.bodySmall)
            Text("Native teacher authentication is not active. Browser login does not establish an app session.",style=MaterialTheme.typography.labelSmall)
        }
    }
}
