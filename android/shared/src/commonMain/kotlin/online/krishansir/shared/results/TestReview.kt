package online.krishansir.shared.results

import kotlinx.serialization.json.*

interface NativeReviewExporter {
    fun exportReview(document: String, completion: NativePdfExportCompletion)
}

internal data class ReviewItem(val number: Int, val question: String, val options: List<String>,
    val chosen: Int?, val correct: Int, val explanation: String?) {
    val group get() = when (chosen) { null -> 3; correct -> 1; else -> 2 }
}

internal data class TestReview(val header: String, val items: List<ReviewItem>, val hindi: Boolean) {
    val labels = if (hindi) listOf("सभी","सही","गलत","छोड़े") else listOf("All","Correct","Wrong","Skipped")
    val summary = labels.indices.joinToString("   ") { i ->
        labels[i] + " " + items.count { i == 0 || it.group == i }
    }
    fun answers(q: ReviewItem): String {
        fun option(index: Int) = "${index + 1}. ${q.options[index]}"
        return (if (hindi) "आपका उत्तर: " else "Your answer: ") +
            (q.chosen?.let { option(it) } ?: labels[3]) + "\n" +
            (if (hindi) "सही उत्तर: " else "Correct answer: ") + option(q.correct)
    }
    fun explanation(q: ReviewItem) = q.explanation?.let { (if (hindi) "व्याख्या: " else "Explanation: ") + it }
        ?: if (hindi) "व्याख्या उपलब्ध नहीं है।" else "No explanation supplied."
    fun document() = buildString {
        appendLine(header)
        appendLine(summary)
        for (q in items) {
            appendLine()
            appendLine("Q${q.number} · ${labels[q.group]}   ${q.question}")
            q.options.forEachIndexed { i, value -> appendLine("    ${i+1}. $value") }
            appendLine(answers(q))
            appendLine(explanation(q))
        }
    }
}

internal fun parseTestReview(raw: String, owner: String, attempt: String, language: String): TestReview {
    val root = Json.parseToJsonElement(raw).jsonObject
    val hi = language == "hi"
    val fallback = if (hi) "en" else "hi"
    fun plain(v: JsonElement?) = (v as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
        ?.trim()?.takeIf { it.isNotEmpty() }?.also { check(it.length <= 64000) }
    fun localized(v: JsonElement?) = if (v is JsonObject) plain(v[language]) ?: plain(v[fallback]) else plain(v)
    check(root["student_id"] == JsonPrimitive(owner) && root["attempt_id"] == JsonPrimitive(attempt))
    fun number(key: String) = root.getValue(key).jsonPrimitive.double.also { check(it.isFinite()) }
    val total = number("total_marks")
    val score = number("score")
    check(total > 0 && score in 0.0..total)
    val title = requireNotNull(localized(root["title"]))
    val details = listOfNotNull(plain(root["student_name"]), localized(root["subject"]),
        plain(root["target_exam"]) ?: plain(root["class_level"]), plain(root["submitted_at"])?.take(10)).joinToString(" · ")
    val rows = root.getValue("questions").jsonArray
    check(rows.size in 1..1000)
    val items = rows.mapIndexed { index, element ->
        val q = element.jsonObject
        val source = q.getValue("options")
        val array = if (source is JsonObject) (source[language] as? JsonArray)?.takeIf { it.isNotEmpty() }
            ?: source.getValue(fallback).jsonArray else source.jsonArray
        check(array.size in 2..100)
        val options = array.map { requireNotNull(localized(it)) }
        fun choice(v: JsonElement): Int {
            check(!v.jsonPrimitive.isString)
            return v.jsonPrimitive.int.also { check(it in options.indices) }
        }
        val selected = q.getValue("selected")
        ReviewItem(index+1, requireNotNull(localized(q["question"])), options,
            if (selected == JsonNull) null else choice(selected), choice(q.getValue("correct")), localized(q["explanation"]))
    }
    return TestReview("$title\n$details\n" + (if (hi) "अंक" else "Score") + "  $score / $total", items, hi)
}
