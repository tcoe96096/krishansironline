package online.krishansir.shared.catalog

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.LocalKsolLanguage
import online.krishansir.shared.ksolText
import online.krishansir.shared.resources.Res
import org.jetbrains.compose.resources.ExperimentalResourceApi

internal val gkStudyModes = setOf("gk", "one", "mcq", "exam", "notes")
internal data class NativeGkQuestion(
    val id: String, val category: String,
    val question: Map<String, String>, val options: List<Map<String, String>>,
    val correct: Int, val explanation: Map<String, String>,
    val source: String, val sourceUrl: String, val exams: List<String>
)

/** Decode the public snapshot using the same JSON-tree approach as the shared
 * catalogue clients. No generated serializer or Gradle compiler plugin is required. */
internal fun decodeNativeGkSnapshot(raw: String): List<NativeGkQuestion> {
    require(raw.length <= 1_000_000) { "GK snapshot is too large" }
    val array = requireNotNull(Json.parseToJsonElement(raw) as? JsonArray) { "GK snapshot must be an array" }
    require(array.isNotEmpty()) { "GK snapshot is empty" }
    fun text(value: JsonElement?, field: String): String {
        val primitive = requireNotNull(value as? JsonPrimitive) { "Missing GK field: $field" }
        require(primitive.isString && primitive.content.isNotBlank()) { "Invalid GK text: $field" }
        return primitive.content
    }
    fun bilingual(value: JsonElement?, field: String): Map<String, String> {
        val objectValue = requireNotNull(value as? JsonObject) { "Invalid GK object: $field" }
        return mapOf("en" to text(objectValue["en"], "$field.en"), "hi" to text(objectValue["hi"], "$field.hi"))
    }
    val entries = array.map { element ->
        val row = requireNotNull(element as? JsonObject) { "Invalid GK row" }
        val options = requireNotNull(row["options"] as? JsonArray) { "Invalid GK options" }
            .mapIndexed { index, value -> bilingual(value, "options[$index]") }
        require(options.size == 4) { "GK question must have four options" }
        val correctValue = requireNotNull(row["correct"] as? JsonPrimitive) { "Missing GK correct answer" }
        val correct = requireNotNull(correctValue.takeUnless { it.isString }?.intOrNull) { "Invalid GK correct answer" }
        require(correct in options.indices) { "GK correct answer is out of range" }
        val sourceUrl = text(row["sourceUrl"], "sourceUrl")
        require(sourceUrl.startsWith("https://")) { "GK source must use HTTPS" }
        val exams = requireNotNull(row["exams"] as? JsonArray) { "Invalid GK exams" }
            .map { text(it, "exams") }
        require(exams.isNotEmpty()) { "GK exams are empty" }
        NativeGkQuestion(
            id = text(row["id"], "id"),
            category = text(row["category"], "category"),
            question = bilingual(row["question"], "question"),
            options = options,
            correct = correct,
            explanation = bilingual(row["explanation"], "explanation"),
            source = text(row["source"], "source"),
            sourceUrl = sourceUrl,
            exams = exams
        )
    }
    require(entries.map { it.id }.distinct().size == entries.size) { "Duplicate GK IDs" }
    return entries
}

/** Bundled public website question bank. No login, profile, or network write is needed. */
@OptIn(ExperimentalResourceApi::class)
@Composable
internal fun NativeGkPractice(initialMode: String, openNews: () -> Unit) {
    val language = LocalKsolLanguage.current.value
    fun tr(en: String, hi: String) = if (language == "hi") hi else en
    fun local(text: Map<String, String>) = text[language] ?: text["en"].orEmpty()
    var data by remember { mutableStateOf<List<NativeGkQuestion>?>(null) }
    var failure by remember { mutableStateOf(false) }
    var retry by remember { mutableStateOf(0) }
    LaunchedEffect(retry) {
        failure = false
        try {
            val bytes = Res.readBytes("files/gk-practice.json")
            require(bytes.size <= 1_000_000)
            data = decodeNativeGkSnapshot(bytes.decodeToString())
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { failure = true }
    }
    var mode by remember(initialMode) { mutableStateOf(initialMode.takeIf { it in gkStudyModes } ?: "gk") }
    var query by remember(initialMode) { mutableStateOf("") }
    var category by remember(initialMode) { mutableStateOf("") }
    var exam by remember(initialMode) { mutableStateOf("") }
    var page by remember(initialMode) { mutableStateOf(0) }
    val answers = remember(initialMode) { mutableStateMapOf<String, Int>() }
    val modes = listOf(
        "gk" to tr("Static GK", "स्थायी सामान्य ज्ञान"),
        "one" to tr("One Liner", "एक पंक्ति तथ्य"),
        "mcq" to tr("MCQ Practice", "MCQ अभ्यास"),
        "exam" to tr("Exam-wise GK", "परीक्षावार सामान्य ज्ञान"),
        "notes" to tr("Revision / PDF", "रिवीजन / PDF")
    )
    TextButton(onClick = openNews) { Text(tr("Daily Current Affairs", "दैनिक करेंट अफेयर्स")) }
    modes.chunked(2).forEach { group ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            group.forEach { (key, label) ->
                FilterChip(selected = key == mode, onClick = { mode = key; page = 0; exam = ""; answers.clear() },
                    label = { Text(label) }, modifier = Modifier.weight(1f))
            }
            if (group.size == 1) Spacer(Modifier.weight(1f))
        }
    }
    Text(tr("Website question bank bundled with this app version.", "इस ऐप संस्करण में वेबसाइट का प्रश्न बैंक शामिल है।"),
        style = MaterialTheme.typography.bodySmall)
    if (failure) {
        Text(tr("Question bank could not be loaded.", "प्रश्न बैंक लोड नहीं हो सका।"), color = MaterialTheme.colorScheme.error)
        TextButton(onClick = { retry++ }) { Text(tr("Retry", "फिर प्रयास करें")) }
        return
    }
    val questions = data
    if (questions == null) { LinearProgressIndicator(Modifier.fillMaxWidth()); return }
    OutlinedTextField(query, { query = it; page = 0 }, Modifier.fillMaxWidth(), singleLine = true,
        label = { Text(tr("Search questions", "प्रश्न खोजें")) })
    GkFilter(tr("Category", "श्रेणी"), category, questions.map { it.category }.distinct().sorted()) {
        category = it; page = 0
    }
    if (mode == "exam") GkFilter(tr("Exam", "परीक्षा"), exam, questions.flatMap { it.exams }.distinct().sorted()) {
        exam = it; page = 0
    }
    val filtered = questions.filter { item ->
        (category.isEmpty() || item.category == category) &&
        (mode != "exam" || exam.isEmpty() || exam in item.exams) &&
        (query.isBlank() || item.question.values.any { it.contains(query, true) } ||
            item.explanation.values.any { it.contains(query, true) } || item.category.contains(query, true))
    }
    val practice = mode == "mcq" || mode == "exam"
    if (practice) {
        val attempted = filtered.count { it.id in answers }
        val correct = filtered.count { answers[it.id] == it.correct }
        Text(tr("Practice score: ", "अभ्यास स्कोर: ") + "$correct / $attempted", style = MaterialTheme.typography.titleSmall)
        TextButton(onClick = { answers.clear() }) { Text(tr("Reset practice", "अभ्यास रीसेट करें")) }
    }
    if (mode == "notes") Text(tr("Read the revision notes here. Current-affairs PDF export is not connected in this app version.",
        "यहाँ रिवीजन नोट्स पढ़ें। इस ऐप संस्करण में करेंट अफेयर्स PDF एक्सपोर्ट उपलब्ध नहीं है।"),
        style = MaterialTheme.typography.bodySmall)
    Text(tr("Questions: ", "प्रश्न: ") + filtered.size)
    val limit = 10
    val lastPage = ((filtered.size - 1).coerceAtLeast(0)) / limit
    val currentPage = page.coerceIn(0, lastPage)
    val uri = LocalUriHandler.current
    filtered.drop(currentPage * limit).take(limit).forEach { item ->
        key(item.id) {
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(item.category, style = MaterialTheme.typography.labelSmall)
                    Text(local(item.question), style = MaterialTheme.typography.titleSmall)
                    val response = answers[item.id]
                    if (practice) {
                        item.options.forEachIndexed { index, option ->
                            OutlinedButton(onClick = { answers[item.id] = index }, modifier = Modifier.fillMaxWidth(),
                                enabled = response == null) { Text(local(option)) }
                        }
                        if (response != null) Text(if (response == item.correct) tr("Correct", "सही") else tr("Incorrect", "गलत"),
                            color = if (response == item.correct) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error)
                    }
                    if (!practice || response != null) {
                        Text(local(item.options[item.correct]), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall)
                        if (mode != "one") Text(local(item.explanation), style = MaterialTheme.typography.bodySmall)
                        var linkFailed by remember(item.id) { mutableStateOf(false) }
                        TextButton(onClick = { linkFailed = runCatching { uri.openUri(item.sourceUrl) }.isFailure }) {
                            Text(item.source)
                        }
                        if (linkFailed) Text(tr("Source could not be opened.", "स्रोत नहीं खुल सका।"), color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
    if (filtered.isEmpty()) Text(tr("No matching questions.", "कोई प्रश्न नहीं मिला।"))
    if (lastPage > 0) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        TextButton(onClick = { page = currentPage - 1 }, enabled = currentPage > 0) { Text(tr("Previous", "पिछला")) }
        Text("${currentPage + 1} / ${lastPage + 1}")
        TextButton(onClick = { page = currentPage + 1 }, enabled = currentPage < lastPage) { Text(tr("Next", "अगला")) }
    }
}

@Composable
private fun GkFilter(label: String, selection: String, values: List<String>, select: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth()) {
        val all = ksolText("All", "सभी")
        OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) {
            Text(label + ": " + selection.ifEmpty { all })
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            DropdownMenuItem(text = { Text(all) }, onClick = { select(""); open = false })
            values.forEach { value ->
                DropdownMenuItem(text = { Text(value) }, onClick = { select(value); open = false })
            }
        }
    }
}
