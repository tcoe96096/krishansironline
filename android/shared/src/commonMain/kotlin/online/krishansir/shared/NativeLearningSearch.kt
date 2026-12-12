package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.StudyPageClient
import online.krishansir.shared.study.StudyReader

/** Search only published catalogue data; never load exam answers or private records. */
@Composable
internal fun NativeLearningSearch(query: String, catalog: PublicCatalogClient?, pages: StudyPageClient?, openTest: (String) -> Unit) {
    val api = catalog
    if (api == null) { Text("Search catalogue unavailable."); return }
    val term = query.trim().take(150)
    var tests by remember(api, term) { mutableStateOf<List<TestItem>>(emptyList()) }
    var materials by remember(api, term) { mutableStateOf<List<StudyItem>>(emptyList()) }
    var busy by remember(api, term) { mutableStateOf(true) }
    var incomplete by remember(api, term) { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    var active by remember(term) { mutableStateOf<StudyItem?>(null) }
    var filter by remember { mutableStateOf("all") }
    var shown by remember(term, filter) { mutableStateOf(20) }
    LaunchedEffect(api, term, retry) {
        busy = true; incomplete = false; tests = emptyList(); materials = emptyList()
        delay(350L)
        val tokens = term.split(Regex("\\s+")).filter { it.isNotBlank() }
        fun matches(vararg values: String): Boolean = tokens.all { token -> values.any { it.contains(token, ignoreCase = true) } }
        val matchedTests = mutableListOf<TestItem>()
        val matchedMaterials = mutableListOf<StudyItem>()
        var allTests = false
        var allMaterials = false
        // Bound network use; disclose when the complete catalogue could not be scanned.
        for (offset in 0 until 1000 step 50) {
            when (val result = api.tests(offset, 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    matchedTests.addAll(result.items.filter { matches(it.titleEn, it.titleHi, it.subject, it.classLevel, it.targetExam.orEmpty()) })
                    if (result.items.size < 50) { allTests = true; break }
                }
            }
        }
        tests = matchedTests.distinctBy { it.id }
        for (offset in 0 until 1000 step 50) {
            when (val result = api.study(offset, limit = 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    matchedMaterials.addAll(result.items.filter { matches(it.title, it.subject, it.chapter, it.classLevel) })
                    if (result.items.size < 50) { allMaterials = true; break }
                }
            }
        }
        materials = matchedMaterials.distinctBy { it.id }
        incomplete = !allTests || !allMaterials
        busy = false
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("all" to "All", "tests" to "Tests", "study" to "Study").forEach { (key, title) ->
            FilterChip(selected = filter == key, onClick = { filter = key }, label = { Text(title) })
        }
    }
    if (busy) { CircularProgressIndicator(); Text("Searching published content…") }
    if (incomplete) {
        Text("Partial results: catalogue limit or connection issue.", color = MaterialTheme.colorScheme.error)
        TextButton(onClick = { retry++ }) { Text("Retry search") }
    }
    if (!busy && tests.isEmpty() && materials.isEmpty()) Text("No matching published content.")
    val visibleTests = if (filter == "study") emptyList() else tests
    val visibleStudy = if (filter == "tests") emptyList() else materials
    if (visibleTests.isNotEmpty()) Text("Tests · ${visibleTests.size}", style = MaterialTheme.typography.titleMedium)
    visibleTests.take(shown).forEach { item ->
        OutlinedCard(onClick = { openTest(item.id) }, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp)) {
                Text(item.titleEn, style = MaterialTheme.typography.titleMedium)
                if (item.titleHi != item.titleEn) Text(item.titleHi)
                Text(item.subject + " · " + item.totalMarks + " marks", style = MaterialTheme.typography.labelMedium)
            }
        }
    }
    if (visibleStudy.isNotEmpty()) Text("Study materials · ${visibleStudy.size}", style = MaterialTheme.typography.titleMedium)
    visibleStudy.take(shown).forEach { item ->
        OutlinedCard(onClick = { active = item }, enabled = pages != null, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp)) {
                Text(item.title, style = MaterialTheme.typography.titleMedium)
                Text(item.classLevel + " · " + item.subject + " · " + item.chapter, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
    if (visibleTests.size > shown || visibleStudy.size > shown) TextButton(onClick = { shown += 20 }) { Text("Show more") }
    val selected = active
    if (selected != null && pages != null) StudyReader(selected, pages) { active = null }
}
