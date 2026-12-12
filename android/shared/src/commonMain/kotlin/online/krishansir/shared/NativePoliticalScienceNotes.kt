package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import org.jetbrains.compose.resources.ExperimentalResourceApi
import online.krishansir.shared.resources.Res

private data class CourseUnit(val id: Int, val en: String, val hi: String, val count: Int)
private val politicalUnits = listOf(
    CourseUnit(1, "Unit 1 • Political Theory", "इकाई 1 • राजनीतिक सिद्धांत", 15),
    CourseUnit(2, "Unit 2 • Political Thought", "इकाई 2 • राजनीतिक चिंतन", 16),
    CourseUnit(3, "Unit 3 • Indian Political Thought", "इकाई 3 • भारतीय राजनीतिक चिंतन", 20),
    CourseUnit(4, "Unit 4 • Comparative Political Analysis", "इकाई 4 • तुलनात्मक राजनीतिक विश्लेषण", 10),
    CourseUnit(5, "Unit 5 • International Relations", "इकाई 5 • अंतरराष्ट्रीय संबंध", 8),
    CourseUnit(6, "Unit 6 • India's Foreign Policy", "इकाई 6 • भारत की विदेश नीति", 9),
    CourseUnit(7, "Unit 7 • Political Institutions in India", "इकाई 7 • भारत में राजनीतिक संस्थाएँ", 12),
    CourseUnit(8, "Unit 8 • Political Processes in India", "इकाई 8 • भारत में राजनीतिक प्रक्रियाएँ", 9),
    CourseUnit(9, "Unit 9 • Public Administration", "इकाई 9 • लोक प्रशासन", 8),
    CourseUnit(10, "Unit 10 • Governance and Public Policy in India", "इकाई 10 • भारत में शासन एवं लोक नीति", 8)
)
private data class CourseChapter(val en: String, val hi: String, val sections: List<List<String>>,
    val questions: List<List<String>>, val refs: List<List<String>>)

private fun parseChapters(raw: String, expected: Int): List<CourseChapter> {
    require(raw.length <= 250000)
    val entries = Json.parseToJsonElement(raw).jsonArray
    require(entries.size == expected)
    return entries.map { entry ->
        val obj = entry.jsonObject
        fun string(key: String) = obj.getValue(key).jsonPrimitive.content
        fun rows(key: String, columns: Int): List<List<String>> =
            obj.getValue(key).jsonArray.map { row ->
                row.jsonArray.map { it.jsonPrimitive.content }.also { require(it.size == columns) }
            }
        CourseChapter(string("title"), string("hi"), rows("sections", 4), rows("questions", 4), rows("refs", 2))
    }
}

@OptIn(ExperimentalResourceApi::class)
@Composable
internal fun NativePoliticalScienceNotes(hindi: Boolean) {
    var unit by remember { mutableStateOf<CourseUnit?>(null) }
    var chapters by remember(unit) { mutableStateOf<List<CourseChapter>?>(null) }
    var failed by remember(unit) { mutableStateOf(false) }
    var active by remember(unit) { mutableStateOf<CourseChapter?>(null) }
    var query by remember(unit) { mutableStateOf("") }
    var showHindi by remember(active, hindi) { mutableStateOf(hindi) }
    LaunchedEffect(unit) {
        val current = unit ?: return@LaunchedEffect
        try {
            val bytes = Res.readBytes("files/competitive/political-science-${current.id}.json")
            chapters = withContext(Dispatchers.Default) { parseChapters(bytes.decodeToString(), current.count) }
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { failed = true }
    }
    Text(if(hindi) "UGC NET राजनीति विज्ञान • विस्तृत अध्ययन" else "UGC NET Political Science · Detailed study", style = MaterialTheme.typography.titleLarge)
    Text(if(hindi) "10 इकाइयाँ • 115 अध्याय • द्विभाषी • ऐप में उपलब्ध" else "10 units · 115 chapters · bilingual · available in app", style = MaterialTheme.typography.labelMedium)
    Text(if(hindi) "वेबसाइट के प्रकाशित नोट्स का इस बिल्ड में शामिल संस्करण।" else "Bundled copy of the website's published notes.", style = MaterialTheme.typography.bodySmall)
    val selected = unit
    if (selected == null) {
        politicalUnits.forEach { item ->
            OutlinedCard(onClick = { unit = item }, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(if(hindi) item.hi else item.en, style = MaterialTheme.typography.titleMedium)
                    Text(item.count.toString() + if(hindi) " अध्याय ›" else " chapters ›", style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    } else {
        TextButton(onClick = { unit = null }) { Text(if(hindi) "‹ सभी इकाइयाँ" else "‹ All units") }
        Text(if(hindi) selected.hi else selected.en, style = MaterialTheme.typography.titleMedium)
        if (failed) Text(if(hindi) "अध्याय पढ़ने में त्रुटि।" else "Chapter resources unavailable.", color = MaterialTheme.colorScheme.error)
        else if (chapters == null) CircularProgressIndicator()
        else {
            OutlinedTextField(query, { query = it.take(150) }, modifier = Modifier.fillMaxWidth(), singleLine = true,
                label = { Text(if(hindi) "अध्याय खोजें" else "Search chapter") })
            val matches = chapters.orEmpty().filter { it.en.contains(query, true) || it.hi.contains(query, true) }
            if (matches.isEmpty()) Text(if(hindi) "कोई अध्याय नहीं मिला।" else "No matching chapter.")
            matches.forEach { chapter ->
                OutlinedCard(onClick = { active = chapter }, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(if(hindi) chapter.hi else chapter.en, style = MaterialTheme.typography.titleMedium)
                        Text(if(hindi) "विस्तृत नोट्स एवं अभ्यास प्रश्न ›" else "Detailed notes and practice questions ›", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
    }
    active?.let { chapter ->
        Dialog(onDismissRequest = { active = null }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Surface(Modifier.fillMaxSize()) {
                Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(onClick = { active = null }) { Text(if(showHindi) "‹ बंद करें" else "‹ Close") }
                        TextButton(onClick = { showHindi = !showHindi }) { Text(if(showHindi) "English" else "हिंदी") }
                    }
                    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(if(showHindi) chapter.hi else chapter.en, style = MaterialTheme.typography.headlineSmall)
                        chapter.sections.forEach { row ->
                            Text(row[if(showHindi) 1 else 0], style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                            Text(row[if(showHindi) 3 else 2], style = MaterialTheme.typography.bodyLarge)
                        }
                        HorizontalDivider()
                        Text(if(showHindi) "अभ्यास प्रश्न" else "Practice questions", style = MaterialTheme.typography.titleLarge)
                        chapter.questions.forEachIndexed { i, row ->
                            var reveal by remember(chapter, i) { mutableStateOf(false) }
                            Text("${i+1}. " + row[if(showHindi) 1 else 0], style = MaterialTheme.typography.titleMedium)
                            TextButton(onClick = { reveal = !reveal }) { Text(if(reveal) { if(showHindi) "उत्तर छिपाएँ" else "Hide answer" } else { if(showHindi) "उत्तर देखें" else "Show answer" }) }
                            if(reveal) Text(row[if(showHindi) 3 else 2])
                        }
                        HorizontalDivider()
                        Text(if(showHindi) "संदर्भ" else "References", style = MaterialTheme.typography.titleMedium)
                        chapter.refs.forEach { ref -> Text(ref[0], style = MaterialTheme.typography.bodyMedium); Text(ref[1], style = MaterialTheme.typography.labelSmall) }
                    }
                }
            }
        }
    }
}
