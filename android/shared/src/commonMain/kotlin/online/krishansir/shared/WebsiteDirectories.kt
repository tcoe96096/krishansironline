package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.catalog.*
import online.krishansir.shared.results.ResultPdfRenderer

internal data class ExamDirectoryEntry(val id:String,val title:String,val hindi:String,val topics:String,val topicsHindi:String)
internal val examDirectory = listOf(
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
                Button(onClick = { openStudy(level.toString()) }, modifier = Modifier.fillMaxWidth()) { Text("Study materials · Subjects & chapters") }
            }
        }
    }
}

@Composable
internal fun CompetitiveDirectory(initialQuery: String = "", catalog: PublicCatalogClient? = null, renderer: ResultPdfRenderer? = null, openTests: (String) -> Unit = {}) {
    val languageState = LocalKsolLanguage.current
    val hindi = languageState.value == "hi"
    var query by remember(initialQuery) { mutableStateOf(initialQuery) }
    var selected by remember(initialQuery) { mutableStateOf(examDirectory.firstOrNull { it.id == initialQuery }) }
    var published by remember(catalog) { mutableStateOf<List<PublishedExam>?>(null) }
    var failed by remember(catalog) { mutableStateOf(false) }
    var retry by remember(catalog) { mutableStateOf(0) }
    LaunchedEffect(catalog, retry) {
        val api = catalog ?: return@LaunchedEffect
        while (true) {
            val rows = mutableListOf<PublishedExam>()
            var complete = false
            for (offset in 0..500 step 50) {
                when (val result = api.competitiveExams(offset)) {
                    CatalogResult.Unavailable -> break
                    is CatalogResult.Loaded -> {
                        rows.addAll(result.items)
                        if (result.items.size < 50) { complete = true; break }
                    }
                }
            }
            published = if (complete) rows.distinctBy { it.id } else null
            failed = !complete
            delay(120000L)
        }
    }
    val live = published
    if (catalog == null || failed) {
        Text("Published examination catalogue unavailable.", color = MaterialTheme.colorScheme.error)
        if (catalog != null) TextButton(onClick = { retry++ }) { Text("Retry") }
        return
    }
    if (live == null) { CircularProgressIndicator(); return }
    val available = live.map { item ->
        val known = examDirectory.firstOrNull { it.id == item.id }
        ExamDirectoryEntry(item.id, item.label, known?.hindi ?: item.label, known?.topics.orEmpty(), known?.topicsHindi.orEmpty())
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!hindi, { languageState.value = "en" }, label = { Text("English") })
        FilterChip(hindi, { languageState.value = "hi" }, label = { Text("हिंदी") })
    }
    val detail = selected?.let { item -> available.firstOrNull { it.id == item.id } }
    if (detail != null) {
        var section by remember(detail.id) { mutableStateOf("syllabus") }
        TextButton(onClick = { selected = null; query = "" }) { Text(if (hindi) "‹ सभी परीक्षाएँ" else "‹ All exams") }
        ElevatedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if(hindi) detail.hindi else detail.title, style = MaterialTheme.typography.titleMedium)
                val sections = listOf("syllabus" to if(hindi) "पाठ्यक्रम" else "Syllabus",
                    "notes" to if(hindi) "अध्ययन नोट्स" else "Study notes",
                    "tests" to if(hindi) "ऑनलाइन टेस्ट" else "Online tests",
                    "updates" to if(hindi) "परीक्षा अपडेट" else "Exam updates",
                    "papers" to if(hindi) "पिछले प्रश्नपत्र" else "Previous papers")
                sections.chunked(2).forEach { group ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        group.forEach { (id, label) ->
                            FilterChip(selected = section == id, onClick = {
                                if (id == "tests") openTests(detail.id) else section = id
                            }, label = { Text(label) }, modifier = Modifier.weight(1f))
                        }
                    }
                }
                if (section == "syllabus") {
                    Text(if(hindi) "तैयारी की रूपरेखा" else "Preparation overview", style = MaterialTheme.typography.labelLarge)
                    Text((if(hindi) detail.topicsHindi else detail.topics).ifBlank { if(hindi) "रूपरेखा अभी प्रकाशित नहीं है।" else "Overview not available." }, style = MaterialTheme.typography.bodySmall)
                    Text(if(hindi) "आधिकारिक परीक्षा पाठ्यक्रम से मिलान आवश्यक है।" else "Verify against the official exam syllabus.", style = MaterialTheme.typography.labelSmall)
                }
            }
        }
        key(detail.id, section) {
            if (section == "syllabus") NativeExamSyllabus(detail.id, hindi) { openTests(detail.id) }
            if (section == "notes") {
                if (detail.id == "ugc-net-political-science") NativePoliticalScienceNotes(hindi, catalog)
                PublishedCompetitiveNotes(catalog, detail.id, hindi)
            }
            if (section == "updates") NativeExamNotices(catalog, detail.id, hindi, renderer)
            if (section == "papers") NativePreviousPapers(detail.id, hindi, renderer)
        }
        return
    }
    OutlinedTextField(query, { query = it }, modifier = Modifier.fillMaxWidth(), singleLine = true,
        label = { Text(if(hindi) "परीक्षा खोजें" else "Search exam") })
    val entries = available.filter { it.title.contains(query,true) || it.hindi.contains(query,true) || it.topics.contains(query,true) || it.topicsHindi.contains(query,true) || it.id.contains(query,true) }
    if(entries.isEmpty()) Text(if(hindi) "कोई परीक्षा नहीं मिली।" else "No matching exams.")
    entries.chunked(2).forEach { pair ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            pair.forEach { exam ->
                ElevatedCard(onClick = { selected = exam }, modifier = Modifier.weight(1f),
                    colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 3.dp)) {
                    Column(Modifier.fillMaxWidth().padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = MaterialTheme.shapes.medium) {
                            Text(exam.title.substringBefore(" ").take(5), Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onPrimaryContainer)
                        }
                        Text(if(hindi) exam.hindi else exam.title, style = MaterialTheme.typography.titleSmall,
                            minLines = 2, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        Text(if(hindi) "देखें ›" else "Explore ›", color = MaterialTheme.colorScheme.primary,
                            style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            if (pair.size == 1) Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
internal fun OfficialBookDirectory(openStudy: (String) -> Unit) {
    val languageState = LocalKsolLanguage.current
    val hindi = languageState.value == "hi"
    fun tr(en: String, hi: String) = if(hindi) hi else en
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!hindi,{ languageState.value = "en" },label = { Text("English") })
        FilterChip(hindi,{ languageState.value = "hi" },label = { Text("हिंदी") })
    }
    Text(tr("KSOL Digital Library","KSOL डिजिटल पुस्तकालय"),style = MaterialTheme.typography.titleLarge)
    Text(tr("Read published KSOL learning materials directly inside the app.","प्रकाशित KSOL अध्ययन सामग्री ऐप में सीधे पढ़ें।"))
    (6..12).toList().chunked(2).forEach { levels ->
        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            levels.forEach { level ->
                OutlinedCard(onClick = { openStudy(level.toString()) },modifier = Modifier.weight(1f)) {
                    Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(tr("Class $level","कक्षा $level"),style = MaterialTheme.typography.titleMedium)
                        Text(tr("Study reader ›","अध्ययन रीडर ›"),style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            if(levels.size == 1) Spacer(Modifier.weight(1f))
        }
    }
    HorizontalDivider()
    Text(tr("NCERT textbook access","NCERT पाठ्यपुस्तकें"),style = MaterialTheme.typography.titleMedium)
    Text(tr("NCERT's textbook terms restrict inclusion in third-party software. Official textbooks are not bundled or mirrored by KSOL. Native textbook integration requires written permission.",
        "NCERT की शर्तों के अनुसार अन्य सॉफ्टवेयर में पुस्तकों को शामिल करने पर रोक है। KSOL में मूल पुस्तकें संग्रहीत या पुनर्प्रकाशित नहीं हैं। Native पुस्तक सुविधा के लिए लिखित अनुमति आवश्यक है।"),style = MaterialTheme.typography.bodySmall)
    Text("ncert.nic.in · epathshala.nic.in",style = MaterialTheme.typography.labelMedium)
}

@Composable
internal fun WebsiteInformation(about:Boolean) {
    Text(if(about) "Our educational platform" else "How can we help?", style = MaterialTheme.typography.titleLarge)
    Text(if(about) "Read the latest educator profile, vision, mission, facilities, achievements and academic team on the official website." else "Use the official support page for technical help, exam and result assistance, feedback, grievances and accessibility.")
    WebsiteResourceLink(if(about) "About KSOL · official website" else "Help centre · official website", if(about) "https://krishansir.online/about/" else "https://krishansir.online/support/")
}

@Composable
private fun PublishedCompetitiveNotes(catalog: PublicCatalogClient?, examId: String, hindi: Boolean) {
    if (catalog == null) return
    var offset by remember(examId) { mutableStateOf(0) }
    var retry by remember(examId) { mutableStateOf(0) }
    var result by remember(examId, offset, retry) { mutableStateOf<CatalogResult<PublishedExamNote>?>(null) }
    LaunchedEffect(catalog, examId, offset, retry) {
        result = catalog.competitiveNotes(examId, offset)
    }
    Text(if (hindi) "प्रकाशित अध्यायवार नोट्स" else "Published chapter-wise notes", style = MaterialTheme.typography.titleMedium)
    when (val loaded = result) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            Text(if (hindi) "नोट्स अभी उपलब्ध नहीं हैं।" else "Notes could not be loaded.")
            TextButton(onClick = { retry++ }) { Text(if (hindi) "पुनः प्रयास" else "Retry") }
        }
        is CatalogResult.Loaded -> {
            if (loaded.items.isEmpty()) Text(if (hindi) "इस पृष्ठ पर प्रकाशित नोट्स नहीं हैं।" else "No published notes on this page.")
            loaded.items.forEach { note ->
                key(note.id) {
                    var expanded by remember { mutableStateOf(false) }
                    OutlinedCard(onClick = { expanded = !expanded }, modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(note.title, style = MaterialTheme.typography.titleMedium)
                            Text(note.subject + " · " + note.chapter, style = MaterialTheme.typography.labelMedium)
                            if (expanded) Text(note.notes, style = MaterialTheme.typography.bodyMedium)
                            Text(if (expanded) "−" else "+", color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(enabled = offset > 0, onClick = { offset -= 10 }) { Text(if (hindi) "पिछला" else "Previous") }
                TextButton(enabled = loaded.items.size == 10 && offset < 99990, onClick = { offset += 10 }) { Text(if (hindi) "अगला" else "Next") }
                TextButton(onClick = { retry++ }) { Text(if (hindi) "रिफ्रेश" else "Refresh") }
            }
        }
    }
}

@Composable
private fun NativeExamNotices(catalog: PublicCatalogClient?, examId: String, hindi: Boolean, renderer: ResultPdfRenderer?) {
    if (catalog == null) return
    var feed by remember(examId) { mutableStateOf<ExamNoticeFeed?>(null) }
    var busy by remember(examId) { mutableStateOf(true) }
    var retry by remember(examId) { mutableStateOf(0) }
    val uri = LocalUriHandler.current
    var linkError by remember(examId) { mutableStateOf(false) }
    var activePdf by remember(examId) { mutableStateOf<PublicLearningPdf?>(null) }
    LaunchedEffect(catalog, examId, retry) {
        while (true) {
            feed = catalog.examNotices(examId)
            busy = false
            delay(300000L)
        }
    }
    Text(if (hindi) "परीक्षा की आधिकारिक सूचनाएँ" else "Official examination notices", style = MaterialTheme.typography.titleMedium)
    TextButton(onClick = { retry++ }) { Text(if (hindi) "रिफ्रेश" else "Refresh") }
    if (busy) { CircularProgressIndicator(); return }
    val loaded = feed
    if (loaded == null) { Text(if(hindi) "सूचनाएँ लोड नहीं हो सकीं।" else "Notices unavailable. Retry."); return }
    if (loaded.sourceStatus == "unavailable") Text(if(hindi) "नवीनतम स्रोत जाँच असफल; उपलब्ध पुरानी सूचनाएँ नीचे हैं।" else "Latest source check failed; saved notices are shown.", color = MaterialTheme.colorScheme.error)
    loaded.checkedAt?.let { Text((if(hindi) "अंतिम स्रोत जाँच: " else "Last source check: ") + it, style = MaterialTheme.typography.labelSmall) }
    if (loaded.items.isEmpty()) Text(if(hindi) "कोई प्रकाशित सूचना उपलब्ध नहीं है।" else "No collected notices for this exam.")
    loaded.items.forEach { item ->
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(item.authority, style = MaterialTheme.typography.labelMedium)
                Text(if(hindi) item.hindi ?: item.title else item.title, style = MaterialTheme.typography.titleMedium)
                Text(item.date ?: item.discoveredAt?.let { (if(hindi) "प्राप्त: " else "Collected: ") + it } ?: if(hindi) "प्रकाशन तिथि उपलब्ध नहीं" else "Publication date unavailable", style = MaterialTheme.typography.bodySmall)
                if(hindi && item.hindi == null) Text("हिंदी अनुवाद उपलब्ध नहीं है।", style = MaterialTheme.typography.labelSmall)
                if (isApprovedLearningPdf(item.url) && renderer != null) {
                    TextButton(onClick = { activePdf = PublicLearningPdf(item.title, item.url) }) {
                        Text(if(hindi) "ऐप में PDF पढ़ें" else "Read PDF in app")
                    }
                } else {
                    TextButton(onClick = { linkError = runCatching { uri.openUri(item.url) }.isFailure }) {
                        Text(if(hindi) "मूल आधिकारिक सूचना ↗" else "Original official notice ↗")
                    }
                }
            }
        }
    }
    if (linkError) Text(if(hindi) "मूल सूचना नहीं खुल सकी।" else "Original notice could not be opened.")
    val selected = activePdf
    if (selected != null && renderer != null) PublicLearningPdfReader(selected, renderer, hindi) { activePdf = null }
}
