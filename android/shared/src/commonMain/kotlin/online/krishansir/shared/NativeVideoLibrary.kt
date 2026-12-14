package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.*
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.*

private data class VideoLesson(val id: String, val title: String, val hindi: String, val level: String, val subject: String, val url: String)

private fun approvedVideo(value: String): Boolean = runCatching {
    val u = Url(value)
    u.protocol == URLProtocol.HTTPS && u.host == "krishansir.online" && u.port == 443 &&
        u.user == null && u.password == null && u.parameters.isEmpty() && u.fragment.isEmpty() &&
        u.encodedPath.endsWith(".mp4", ignoreCase = true)
}.getOrDefault(false)

private suspend fun publishedVideoLessons(): List<VideoLesson>? {
    val client = HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    return try {
        val response = client.get("https://krishansir.online/mobile-data/videos/index.json")
        if(!response.status.isSuccess()) return null
        val bytes = response.bodyAsChannel().readRemaining(512001L).readByteArray()
        require(bytes.size <= 512000)
        val root = Json.parseToJsonElement(bytes.decodeToString()).jsonObject
        require(root.getValue("schemaVersion").jsonPrimitive.int == 1)
        val items = root.getValue("items").jsonArray
        require(items.size <= 1000)
        items.map { item ->
            val row = item.jsonObject
            fun text(key: String, max: Int) = row.getValue(key).jsonPrimitive.content.also { require(it.length in 1..max) }
            val id = text("id",120).also { require(Regex("^[A-Za-z0-9_-]+$").matches(it)) }
            val url = text("url",2048).also { require(approvedVideo(it)) }
            val level = text("classLevel",2).also { require(it in (6..12).map { n -> n.toString() }) }
            VideoLesson(id,text("title",200),text("titleHi",200),level,text("subject",100),url)
        }.also { require(it.map { v -> v.id }.distinct().size == it.size) }
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { null }
      finally { client.close() }
}

internal fun lessonCheckpoint(positionMs: Long, durationMs: Long): Int? {
    if (durationMs !in 1L..Int.MAX_VALUE.toLong() || positionMs !in 0L..durationMs) return null
    if (positionMs < 1000L || durationMs - positionMs <= 1500L) return 0
    return positionMs.toInt()
}

/** Empty means off. A null read is a storage failure, never consent. */
interface LessonStorage {
    fun readLessons(owner: String): String?
    fun writeLessons(owner: String, value: String): Boolean
}

private val lessonLock = Mutex()

internal class LessonPositions {
    private val entries = mutableStateMapOf<String, Pair<String, Int>>()
    private val recent = mutableListOf<String>()
    private var published: Map<String,String>? = null
    private var persist: ((String, Boolean) -> Unit)? = null
    var enabled by mutableStateOf(false)
        private set
    var available by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set
    var changing by mutableStateOf(false)
        private set

    suspend fun connect(storage: LessonStorage, owner: String, scope: CoroutineScope) {
        if (available || owner.isBlank()) return
        failed = false
        val raw = lessonLock.withLock {
            withContext(Dispatchers.Default) { runCatching { storage.readLessons(owner) }.getOrNull() }
        }
        if (raw == null) { failed = true; return }
        if (raw.isNotEmpty()) {
            val restored = runCatching {
                require(raw.length <= 32768)
                val root = Json.parseToJsonElement(raw).jsonObject
                require(root["version"] == JsonPrimitive(1))
                val rows = root.getValue("items").jsonArray
                require(rows.size <= 10)
                rows.map { row ->
                    val fields = row.jsonObject
                    val id = fields.getValue("id").jsonPrimitive.content
                    val url = fields.getValue("url").jsonPrimitive.content
                    val ms = fields.getValue("ms").jsonPrimitive.int
                    require(id.length in 1..120 && url.length <= 2048 && approvedVideo(url) && ms >= 1000)
                    id to (url to ms)
                }
            }.getOrNull()
            if (restored == null) { failed = true; return }
            val older = mutableListOf<String>()
            for ((id, entry) in restored) {
                if (id !in recent && (published == null || published?.get(id) == entry.first)) {
                    entries[id] = entry
                    older.add(id)
                }
            }
            recent.addAll(0, older)
            enabled = true
        }
        failed = false
        persist = { data, toggle ->
            scope.launch {
                val ok = lessonLock.withLock {
                    withContext(Dispatchers.Default) { runCatching { storage.writeLessons(owner, data) }.getOrDefault(false) }
                }
                failed = !ok
                if (toggle) {
                    if (ok) enabled = data.isNotEmpty()
                    changing = false
                }
            }
        }
        available = true
    }

    private fun encoded(): String = buildJsonObject {
        put("version", 1)
        put("items", buildJsonArray {
            for (id in recent.takeLast(10)) {
                val (url, ms) = entries[id] ?: continue
                add(buildJsonObject { put("id", id); put("url", url); put("ms", ms) })
            }
        })
    }.toString()

    fun changePersistence(value: Boolean) {
        val save = persist ?: return
        if (changing) return
        changing = true
        save(if (value) encoded() else "", true)
    }

    fun flush() {
        if (enabled && !changing) persist?.invoke(encoded(), false)
    }

    fun position(id: String, url: String): Int = entries[id]?.takeIf { it.first == url }?.second ?: 0

    fun record(id: String, url: String, ms: Int) {
        if (ms < 0) return
        val old = position(id, url)
        if (old == ms) return
        recent.remove(id)
        if (ms == 0) entries.remove(id) else {
            entries[id] = url to ms
            recent.add(id)
        }
        if (ms == 0 || old == 0 || old / 15000 != ms / 15000) flush()
    }

    fun retainPublished(sources: Map<String, String>) {
        published = sources
        val removed = entries.keys.filter { sources[it] != entries[it]?.first }
        removed.forEach { entries.remove(it); recent.remove(it) }
        if (removed.isNotEmpty()) flush()
    }
}

internal fun lessonTime(ms: Int): String {
    val seconds = ms.coerceAtLeast(0) / 1000
    val minutes = seconds / 60
    val prefix = if (minutes >= 60) "${minutes / 60}:" + (minutes % 60).toString().padStart(2, '0')
        else minutes.toString()
    return prefix + ":" + (seconds % 60).toString().padStart(2, '0')
}

@Composable
internal expect fun PlatformLessonVideo(url: String, modifier: Modifier, resumeMs: Int, onPosition: (Int) -> Unit, onError: () -> Unit)

@Composable
internal fun NativeVideoLibrary(positions: LessonPositions, retryRead: () -> Unit) {
    val languageState = LocalKsolLanguage.current
    val hindi = languageState.value == "hi"
    fun tr(en: String, hi: String) = if(hindi) hi else en
    var items by remember { mutableStateOf<List<VideoLesson>?>(null) }
    var loading by remember { mutableStateOf(true) }
    var refresh by remember { mutableStateOf(0) }
    var level by remember { mutableStateOf("All") }
    var menu by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var active by remember { mutableStateOf<VideoLesson?>(null) }
    LaunchedEffect(refresh) {
        loading = true
        items = publishedVideoLessons()
        items?.let { published -> positions.retainPublished(published.associate { it.id to it.url }) }
        loading = false
    }
    Text(tr("Video classes","वीडियो कक्षाएँ"),style = MaterialTheme.typography.titleLarge)
    if (positions.available) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Text(tr("Remember last 10 lessons on this phone", "इस फ़ोन पर पिछले 10 वीडियो की प्रगति याद रखें"), Modifier.weight(1f))
            Switch(checked = positions.enabled, enabled = !positions.changing, onCheckedChange = { positions.changePersistence(it) })
        }
        Text(tr("Turn off to erase saved positions. Session progress stays until you leave the account.",
            "बंद करने पर सहेजी गई प्रगति हटेगी। मौजूदा सत्र की प्रगति लॉगआउट तक रहेगी।"),
            style = MaterialTheme.typography.bodySmall)
    }
    if (positions.failed) {
        if (!positions.available) {
            Text(tr("Saved progress could not be read.", "सहेजी गई प्रगति पढ़ी नहीं जा सकी।"),
                color = MaterialTheme.colorScheme.error)
            TextButton(onClick = retryRead) {
                Text(tr("Retry loading progress", "प्रगति फिर से लोड करें"))
            }
        } else {
            Text(tr("Progress settings or changes could not be saved.", "प्रगति या उसकी सेटिंग सहेजी नहीं जा सकी।"),
                color = MaterialTheme.colorScheme.error)
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChip(!hindi,{ languageState.value = "en" },label={Text("English")})
        FilterChip(hindi,{ languageState.value = "hi" },label={Text("हिंदी")})
        TextButton(onClick={refresh++},enabled=!loading){Text(tr("Refresh","रिफ्रेश"))}
    }
    OutlinedTextField(query,{query=it.take(150)},label={Text(tr("Search lesson","वीडियो खोजें"))},singleLine=true,modifier=Modifier.fillMaxWidth())
    Box {
        OutlinedButton(onClick={menu=true}) { Text(tr("Class: ","कक्षा: ")+level) }
        DropdownMenu(menu,{menu=false}) { (listOf("All")+(6..12).map{it.toString()}).forEach{ item -> DropdownMenuItem(text={Text(item)},onClick={level=item;menu=false}) } }
    }
    val found = items.orEmpty().filter { (level=="All" || it.level==level) && listOf(it.title,it.hindi,it.subject).any{ s -> s.contains(query,true) } }
    if(loading) CircularProgressIndicator()
    else if(items == null) Text(tr("Video catalogue unavailable. Refresh to retry.","वीडियो सूची उपलब्ध नहीं है। पुनः प्रयास करें।"))
    else {
        if(found.isEmpty()) Text(tr("No published videos match this selection.","इस चयन में कोई प्रकाशित वीडियो नहीं है।"))
        found.forEach { lesson ->
            OutlinedCard(onClick={active=lesson},modifier=Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                    Text(if(hindi) lesson.hindi else lesson.title,style=MaterialTheme.typography.titleMedium)
                    Text(tr("Class ","कक्षा ")+lesson.level+" · "+lesson.subject)
                    val resume = if (active == null) positions.position(lesson.id, lesson.url) else 0
                    if (resume > 0) {
                        val time = lessonTime(resume)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Button(onClick = { active = lesson }, modifier = Modifier.weight(1f)) {
                                Text(tr("Resume $time", "$time से चलाएँ"))
                            }
                            OutlinedButton(onClick = {
                                positions.record(lesson.id, lesson.url, 0)
                                active = lesson
                            }, modifier = Modifier.weight(1f)) {
                                Text(tr("Start over", "शुरू से"))
                            }
                        }
                    } else Text(tr("Play inside app ›","ऐप में चलाएँ ›"),color=MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
    active?.let { lesson ->
        DisposableEffect(lesson.id) { onDispose { positions.flush() } }
        var error by remember(lesson.id) { mutableStateOf(false) }
        var attempt by remember(lesson.id) { mutableStateOf(0) }
        Dialog(onDismissRequest={active=null},properties=DialogProperties(usePlatformDefaultWidth=false)) {
            Surface(Modifier.fillMaxSize()) {
                Column(Modifier.fillMaxSize().safeDrawingPadding().padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth()) {
                        Text(if(hindi) lesson.hindi else lesson.title,Modifier.weight(1f),maxLines=2,style=MaterialTheme.typography.titleMedium)
                        TextButton(onClick={active=null}) { Text(tr("Close","बंद करें")) }
                    }
                    if(error) {
                        Text(tr("Playback unavailable. Check connection or retry.","वीडियो नहीं चल सका। कनेक्शन जाँचें या पुनः प्रयास करें।"))
                        val checkpoint = positions.position(lesson.id, lesson.url)
                        val time = lessonTime(checkpoint)
                        Button(onClick={error=false;attempt++}) {
                            Text(if (checkpoint > 0) tr("Retry from $time","$time से फिर चलाएँ") else tr("Retry","पुनः प्रयास"))
                        }
                        if (checkpoint > 0) TextButton(onClick={positions.record(lesson.id, lesson.url, 0);error=false;attempt++}) {
                            Text(tr("Start over","शुरू से चलाएँ"))
                        }
                    } else key(lesson.id, lesson.url, attempt) {
                        val startAt = remember { positions.position(lesson.id, lesson.url) }
                        PlatformLessonVideo(lesson.url, Modifier.fillMaxWidth().weight(1f), startAt,
                            onPosition = { positions.record(lesson.id, lesson.url, it) }, onError = { error = true })
                    }
                    val index = found.indexOfFirst { it.id == lesson.id }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(enabled=index>0,modifier=Modifier.weight(1f),onClick={
                            positions.flush()
                            found.getOrNull(index-1)?.let { active=it }
                        }) { Text(tr("Previous","पिछला")) }
                        OutlinedButton(modifier=Modifier.weight(1f),onClick={
                            positions.record(lesson.id,lesson.url,0)
                            error=false;attempt++
                        }) { Text(tr("Restart","शुरू से")) }
                        Button(enabled=index>=0 && index<found.lastIndex,modifier=Modifier.weight(1f),onClick={
                            positions.flush()
                            found.getOrNull(index+1)?.let { active=it }
                        }) { Text(tr("Next","अगला")) }
                    }
                    if(index>=0) Text(tr("Lesson ","पाठ ")+(index+1)+" / "+found.size,style=MaterialTheme.typography.labelSmall)
                    Text(tr("Streaming uses internet data. Playback starts with the player controls.","वीडियो के लिए इंटरनेट डेटा आवश्यक है। प्लेयर से वीडियो चलाएँ।"),style=MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
