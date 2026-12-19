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

private data class SearchCatalogSnapshot(
    val tests: List<TestItem>,
    val materials: List<StudyItem>,
    val incomplete: Boolean
)

/** Match every query token against published catalogue metadata without requiring one field to contain the full phrase. */
internal fun matchesLearningSearch(term: String, vararg values: String): Boolean {
    val tokens = term.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    return tokens.isNotEmpty() && tokens.all { token ->
        values.any { value -> value.contains(token, ignoreCase = true) }
    }
}

/**
 * Search only published catalogue data; never load exam answers or private records.
 * The public catalogue is scanned once per mounted search session. Subsequent keystrokes
 * filter that in-memory snapshot instead of repeating up to forty public page requests.
 */
@Composable
internal fun NativeLearningSearch(query: String, catalog: PublicCatalogClient?, pages: StudyPageClient?, openTest: (String) -> Unit) {
    val api = catalog
    if (api == null) { Text("Search catalogue unavailable."); return }
    val term = query.trim().take(150)
    var snapshot by remember(api) { mutableStateOf<SearchCatalogSnapshot?>(null) }
    var busy by remember(api) { mutableStateOf(false) }
    var retry by remember(api) { mutableStateOf(0) }
    var active by remember(term) { mutableStateOf<StudyItem?>(null) }
    var filter by remember { mutableStateOf("all") }
    var shown by remember(term, filter) { mutableStateOf(20) }

    LaunchedEffect(api, retry) {
        if (snapshot != null) return@LaunchedEffect
        busy = true
        delay(350L)
        val loadedTests = mutableListOf<TestItem>()
        val loadedMaterials = mutableListOf<StudyItem>()
        var allTests = false
        var allMaterials = false
        // Bound network use and disclose when the complete catalogue could not be scanned.
        for (offset in 0 until 1000 step 50) {
            when (val result = api.tests(offset, 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    loadedTests.addAll(result.items)
                    if (result.items.size < 50) { allTests = true; break }
                }
            }
        }
        for (offset in 0 until 1000 step 50) {
            when (val result = api.study(offset, limit = 50)) {
                CatalogResult.Unavailable -> break
                is CatalogResult.Loaded -> {
                    loadedMaterials.addAll(result.items)
                    if (result.items.size < 50) { allMaterials = true; break }
                }
            }
        }
        snapshot = SearchCatalogSnapshot(
            tests = loadedTests.distinctBy { it.id },
            materials = loadedMaterials.distinctBy { it.id },
            incomplete = !allTests || !allMaterials
        )
        busy = false
    }

    val current = snapshot
    val tests = current?.tests.orEmpty().filter { item ->
        matchesLearningSearch(term, item.titleEn, item.titleHi, item.subject, item.classLevel, item.targetExam.orEmpty())
    }
    val materials = current?.materials.orEmpty().filter { item ->
        matchesLearningSearch(term, item.title, item.subject, item.chapter, item.classLevel)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("all" to "All", "tests" to "Tests", "study" to "Study").forEach { (key, title) ->
            FilterChip(selected = filter == key, onClick = { filter = key }, label = { Text(title) })
        }
    }
    if (busy && current == null) { CircularProgressIndicator(); Text("Searching published content…") }
    if (current?.incomplete == true) {
        Text("Partial results: catalogue limit or connection issue.", color = MaterialTheme.colorScheme.error)
        TextButton(onClick = { snapshot = null; retry++ }) { Text("Retry search") }
    }
    if (current != null && !busy && tests.isEmpty() && materials.isEmpty()) Text("No matching published content.")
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
