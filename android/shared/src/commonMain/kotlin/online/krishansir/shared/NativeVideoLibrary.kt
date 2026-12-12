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
import kotlinx.coroutines.CancellationException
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

@Composable
internal expect fun PlatformLessonVideo(url: String, modifier: Modifier, resumeMs: Int, onPosition: (Int) -> Unit, onError: () -> Unit)

@Composable
internal fun NativeVideoLibrary() {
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
        loading = false
    }
    Text(tr("Video classes","वीडियो कक्षाएँ"),style = MaterialTheme.typography.titleLarge)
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
    if(loading) CircularProgressIndicator()
    else if(items == null) Text(tr("Video catalogue unavailable. Refresh to retry.","वीडियो सूची उपलब्ध नहीं है। पुनः प्रयास करें।"))
    else {
        val found = items.orEmpty().filter { (level=="All" || it.level==level) && listOf(it.title,it.hindi,it.subject).any{ s -> s.contains(query,true) } }
        if(found.isEmpty()) Text(tr("No published videos match this selection.","इस चयन में कोई प्रकाशित वीडियो नहीं है।"))
        found.forEach { lesson ->
            OutlinedCard(onClick={active=lesson},modifier=Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                    Text(if(hindi) lesson.hindi else lesson.title,style=MaterialTheme.typography.titleMedium)
                    Text(tr("Class ","कक्षा ")+lesson.level+" · "+lesson.subject)
                    Text(tr("Play inside app ›","ऐप में चलाएँ ›"),color=MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
    active?.let { lesson ->
        var checkpoint by remember(lesson.id, lesson.url) { mutableStateOf(0) }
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
                        val seconds = checkpoint / 1000
                        val time = (seconds / 60).toString() + ":" + (seconds % 60).toString().padStart(2,'0')
                        Button(onClick={error=false;attempt++}) {
                            Text(if (checkpoint > 0) tr("Retry from $time","$time से फिर चलाएँ") else tr("Retry","पुनः प्रयास"))
                        }
                        if (checkpoint > 0) TextButton(onClick={checkpoint=0;error=false;attempt++}) {
                            Text(tr("Start over","शुरू से चलाएँ"))
                        }
                    } else key(lesson.id, lesson.url, attempt) {
                        val startAt = remember { checkpoint }
                        PlatformLessonVideo(lesson.url, Modifier.fillMaxWidth().weight(1f), startAt,
                            onPosition = { checkpoint = it }, onError = { error = true })
                    }
                    Text(tr("Streaming uses internet data. Playback starts with the player controls.","वीडियो के लिए इंटरनेट डेटा आवश्यक है। प्लेयर से वीडियो चलाएँ।"),style=MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}
