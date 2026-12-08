package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.*

private const val releases = "https://github.com/tcoe96096/krishansironline/releases"
private const val api = "https://api.github.com/repos/tcoe96096/krishansironline/releases?per_page=30"
private val tagPattern = Regex("^android-v([1-9][0-9]{0,8})$")
private data class AndroidRelease(val code: Int, val link: String)

private suspend fun latestAndroidRelease(client: HttpClient): AndroidRelease? {
    val response = client.get(api) { header("Accept", "application/vnd.github+json") }
    check(response.status.isSuccess())
    val raw = response.bodyAsText()
    check(raw.length <= 1000000)
    return Json.parseToJsonElement(raw).jsonArray.mapNotNull { entry ->
        val row = entry as? JsonObject ?: return@mapNotNull null
        if (row["draft"] != JsonPrimitive(false)) return@mapNotNull null
        val tag = (row["tag_name"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
        val code = tagPattern.matchEntire(tag)?.groupValues?.get(1)?.toIntOrNull() ?: return@mapNotNull null
        val url = "$releases/download/$tag/KSOL.apk"
        val assets = row["assets"] as? JsonArray ?: return@mapNotNull null
        if (assets.none { asset ->
            val a = asset as? JsonObject
            a?.get("name") == JsonPrimitive("KSOL.apk") && a["browser_download_url"] == JsonPrimitive(url)
        }) return@mapNotNull null
        AndroidRelease(code, url)
    }.maxByOrNull { it.code }
}

@Composable
internal fun AndroidUpdatePanel(installedCode: Int) {
    val client = remember { HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } }
    DisposableEffect(client) { onDispose { client.close() } }
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Check the official KSOL release channel.") }
    var available by remember { mutableStateOf<AndroidRelease?>(null) }
    var openFailed by remember { mutableStateOf(false) }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            Text("App updates", style = MaterialTheme.typography.titleLarge)
            Text("Installed build: $installedCode", style = MaterialTheme.typography.bodySmall)
            Text(status, style = MaterialTheme.typography.bodyMedium)
            Button(enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = {
                busy = true
                available = null
                openFailed = false
                scope.launch {
                    try {
                        val latest = latestAndroidRelease(client)
                        if (latest == null) status = "No published Android release yet."
                        else if (latest.code <= installedCode) status = "No newer published version."
                        else {
                            available = latest
                            status = "New build ${latest.code} available."
                        }
                    } catch (e: CancellationException) { throw e }
                      catch (_: Exception) { status = "Could not check updates. Try again." }
                    finally { busy = false }
                }
            }) { Text(if (busy) "Checking…" else "Check for updates") }
            available?.let { release ->
                OutlinedButton(modifier = Modifier.fillMaxWidth(), onClick = {
                    openFailed = runCatching { uri.openUri(release.link) }.isFailure
                }) { Text("Download update APK") }
                Text("Android will ask you to approve installation. The update must match the installed app signing certificate.",
                    style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = { openFailed = runCatching { uri.openUri(releases) }.isFailure }) { Text("Official release page") }
            if (openFailed) Text("Could not open download.", color = MaterialTheme.colorScheme.error)
        }
    }
}
