package online.krishansir.shared.study

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.*
import online.krishansir.shared.ksolText

/** Device-only history of confirmed public study exports. No paths, credentials or exam records. */
interface StudyExportHistoryStore {
    fun read(): String?
    fun write(value: String): Boolean
}

internal data class StudyExportEntry(val title: String, val format: String)
internal class StudyExportHistory(private val store: StudyExportHistoryStore?) {
    private val formats = setOf("pdf","pptx","docx")
    private fun read(): List<StudyExportEntry> = runCatching {
        val raw = store?.read() ?: return@runCatching emptyList()
        require(raw.length <= 65536)
        val array = Json.parseToJsonElement(raw).jsonArray
        require(array.size <= 30)
        array.map {
            val obj=it.jsonObject
            val title=obj.getValue("title").jsonPrimitive.content
            val format=obj.getValue("format").jsonPrimitive.content
            require(title.isNotBlank() && title.length <= 500 && format in formats)
            StudyExportEntry(title,format)
        }
    }.getOrDefault(emptyList())
    var entries by mutableStateOf(read())
        private set
    var saveFailed by mutableStateOf(false)
        private set
    private fun replace(next: List<StudyExportEntry>) {
        val encoded=buildJsonArray {
            next.forEach { entry -> add(buildJsonObject {
                put("title",entry.title); put("format",entry.format)
            }) }
        }.toString()
        val target = store
        if(target != null && !runCatching { target.write(encoded) }.getOrDefault(false)) {
            saveFailed=true
            return
        }
        entries=next
        saveFailed=false
    }
    fun record(title: String, format: String) {
        if(title.isBlank() || format !in formats) return
        val entry=StudyExportEntry(title.take(500),format)
        replace((listOf(entry)+entries.filterNot { it==entry }).take(30))
    }
    fun clear() = replace(emptyList())
}
internal val LocalStudyExportHistory = staticCompositionLocalOf<StudyExportHistory?> { null }

@Composable
internal fun StudyExportHistoryPanel(history: StudyExportHistory) {
    var expanded by remember { mutableStateOf(false) }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            Text(ksolText("Study downloads","अध्ययन डाउनलोड"),style=MaterialTheme.typography.titleMedium)
            Text(ksolText("Recently exported materials: ","हाल में सुरक्षित सामग्री: ")+history.entries.size)
            Text(ksolText("Open saved copies in your device Files app. This history does not verify whether a copy still exists or where it was saved.","सुरक्षित प्रतियाँ फोन के Files ऐप में खोलें। यह सूची फाइल की वर्तमान मौजूदगी या स्थान की पुष्टि नहीं करती।"),style=MaterialTheme.typography.bodySmall)
            if(history.entries.isNotEmpty()) {
                TextButton(onClick={expanded=!expanded}) {
                    Text(if(expanded) ksolText("Hide history","सूची छिपाएँ") else ksolText("Show history","डाउनलोड सूची देखें"))
                }
                if(expanded) {
                    history.entries.forEach { entry ->
                        Text(entry.title+" · "+entry.format.uppercase(),style=MaterialTheme.typography.bodyMedium)
                    }
                    OutlinedButton(onClick={history.clear();expanded=false}) { Text(ksolText("Clear history only","केवल सूची साफ करें")) }
                }
            }
            if(history.saveFailed) Text(ksolText("Could not update the local history.","स्थानीय सूची अपडेट नहीं हो सकी।"),color=MaterialTheme.colorScheme.error)
        }
    }
}
