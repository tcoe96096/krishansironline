package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp

private data class ExamDirectoryEntry(val id:String,val title:String,val hindi:String,val topics:String,val topicsHindi:String)
private val examDirectory = listOf(
    ExamDirectoryEntry("htet", "HTET – PRT / TGT / PGT", "HTET – PRT / TGT / PGT", "Child Development • Pedagogy • Hindi & English • Reasoning • Haryana GK • Subject Knowledge", "बाल विकास • शिक्षाशास्त्र • हिंदी एवं अंग्रेज़ी • तर्कशक्ति • हरियाणा सामान्य ज्ञान • विषय ज्ञान"),
    ExamDirectoryEntry("ctet", "CTET – Paper I & II", "CTET – पेपर I एवं II", "Child Development • Learning & Pedagogy • Language I & II • Mathematics • Environmental Studies • Social Studies", "बाल विकास • अधिगम एवं शिक्षाशास्त्र • भाषा I एवं II • गणित • पर्यावरण अध्ययन • सामाजिक अध्ययन"),
    ExamDirectoryEntry("ugc-net-political-science", "UGC NET – Political Science", "UGC NET – राजनीति विज्ञान", "Political Theory • Indian Government • Comparative Politics • International Relations • Public Administration • Political Thought", "राजनीतिक सिद्धांत • भारतीय शासन • तुलनात्मक राजनीति • अंतरराष्ट्रीय संबंध • लोक प्रशासन • राजनीतिक चिंतन"),
    ExamDirectoryEntry("ugc-net-education", "UGC NET – Education", "UGC NET – शिक्षा", "Educational Philosophy • Psychology • Research & Statistics • Curriculum • Teacher Education • Educational Management", "शिक्षा दर्शन • मनोविज्ञान • शोध एवं सांख्यिकी • पाठ्यचर्या • शिक्षक शिक्षा • शैक्षिक प्रबंधन"),
    ExamDirectoryEntry("upsc-hpsc", "UPSC / HPSC – General Studies", "UPSC / HPSC – सामान्य अध्ययन", "Indian History • Geography • Constitution • Economy • Environment • Science & Technology • Current Affairs", "भारतीय इतिहास • भूगोल • संविधान • अर्थव्यवस्था • पर्यावरण • विज्ञान एवं प्रौद्योगिकी • समसामयिकी"),
    ExamDirectoryEntry("teacher-recruitment", "Teacher Recruitment", "शिक्षक भर्ती", "PRT / TGT / PGT preparation • Teaching Aptitude • Child Development & Pedagogy • Subject Knowledge (including Social Science) • General Awareness", "PRT / TGT / PGT की तैयारी • शिक्षण अभिरुचि • बाल विकास एवं शिक्षाशास्त्र • विषय ज्ञान (सामाजिक विज्ञान सहित) • सामान्य जागरूकता"),
    ExamDirectoryEntry("railways", "Railways", "रेलवे भर्ती", "Mathematics • General Intelligence & Reasoning • General Awareness • General Science", "गणित • सामान्य बुद्धिमत्ता एवं तर्कशक्ति • सामान्य जागरूकता • सामान्य विज्ञान"),
    ExamDirectoryEntry("ssc", "SSC", "SSC", "Quantitative Aptitude • General Intelligence & Reasoning • English • General Awareness", "गणितीय योग्यता • सामान्य बुद्धिमत्ता एवं तर्कशक्ति • अंग्रेज़ी • सामान्य जागरूकता"),
    ExamDirectoryEntry("state-pcs", "State PCS", "राज्य PCS", "Indian Polity • History • Geography • Economy • State-specific General Knowledge • Current Affairs", "भारतीय राजव्यवस्था • इतिहास • भूगोल • अर्थव्यवस्था • राज्य विशेष सामान्य ज्ञान • समसामयिकी"),
    ExamDirectoryEntry("banking", "Banking", "बैंकिंग", "Quantitative Aptitude • Reasoning • English • Banking Awareness • General Awareness", "गणितीय योग्यता • तर्कशक्ति • अंग्रेज़ी • बैंकिंग जागरूकता • सामान्य जागरूकता"),
    ExamDirectoryEntry("haryana-cet", "Haryana CET", "हरियाणा CET", "Haryana GK • General Awareness • Reasoning • Mathematics • Hindi & English • Computer Awareness", "हरियाणा सामान्य ज्ञान • सामान्य जागरूकता • तर्कशक्ति • गणित • हिंदी एवं अंग्रेज़ी • कंप्यूटर ज्ञान")
)

@Composable
internal fun WebsiteResourceLink(label:String,url:String) {
    val uri = LocalUriHandler.current
    var failed by remember(url) { mutableStateOf(false) }
    OutlinedButton(onClick = { failed = runCatching { uri.openUri(url) }.isFailure }, modifier = Modifier.fillMaxWidth()) {
        Text(label + " ↗")
    }
    if (failed) Text("Unable to open website. Try again.", color = MaterialTheme.colorScheme.error)
}

@Composable
internal fun SchoolClassDirectory(openStudy:(String)->Unit) {
    Text("Choose your class", style = MaterialTheme.typography.titleLarge)
    (6..12).forEach { level ->
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Class $level · कक्षा $level", style = MaterialTheme.typography.titleMedium)
                Button(onClick = { openStudy(level.toString()) }, modifier = Modifier.fillMaxWidth()) { Text("Native study materials") }
                WebsiteResourceLink("Class $level website · subjects and chapters", "https://krishansir.online/classes/?class=$level")
            }
        }
    }
}

@Composable
internal fun CompetitiveDirectory(initialQuery: String = "") {
    var hindi by remember { mutableStateOf(false) }
    var query by remember(initialQuery) { mutableStateOf(initialQuery) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!hindi, { hindi = false }, label = { Text("English") })
        FilterChip(hindi, { hindi = true }, label = { Text("हिंदी") })
    }
    OutlinedTextField(query, { query = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Search exam") })
    val entries = examDirectory.filter { it.title.contains(query,true) || it.hindi.contains(query,true) || it.topics.contains(query,true) || it.topicsHindi.contains(query,true) }
    if(entries.isEmpty()) Text("No matching exams.")
    entries.forEach { exam ->
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if(hindi) exam.hindi else exam.title, style = MaterialTheme.typography.titleMedium)
                Text(if(hindi) exam.topicsHindi else exam.topics, style = MaterialTheme.typography.bodySmall)
                WebsiteResourceLink(if(hindi) "वेबसाइट पर पाठ्यक्रम व तैयारी" else "Website syllabus & preparation", "https://krishansir.online/all-exams/?exam=" + exam.id)
            }
        }
    }
    Text("Exam directory from the website catalogue; live syllabus, updates and previous papers open on the website.", style = MaterialTheme.typography.labelSmall)
}

@Composable
internal fun OfficialBookDirectory() {
    Text("NCERT Digital Library · Classes 1–12", style = MaterialTheme.typography.titleLarge)
    Text("Choose class, subject and language on the official portals. Free access; no KSOL login required.")
    WebsiteResourceLink("NCERT official textbooks", "https://www.ncert.nic.in/textbook.php")
    WebsiteResourceLink("Official ePathshala", "https://www.epathshala.gov.in/")
    Text("KSOL links to the official resources; textbooks are not hosted or reproduced by the app.", style = MaterialTheme.typography.bodySmall)
}

@Composable
internal fun WebsiteInformation(about:Boolean) {
    Text(if(about) "Our educational platform" else "How can we help?", style = MaterialTheme.typography.titleLarge)
    Text(if(about) "Read the latest educator profile, vision, mission, facilities, achievements and academic team on the official website." else "Use the official support page for technical help, exam and result assistance, feedback, grievances and accessibility.")
    WebsiteResourceLink(if(about) "About KSOL · official website" else "Help centre · official website", if(about) "https://krishansir.online/about/" else "https://krishansir.online/support/")
}
