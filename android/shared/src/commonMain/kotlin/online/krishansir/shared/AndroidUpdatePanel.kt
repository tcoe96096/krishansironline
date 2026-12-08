package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.isSuccess
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.*

private const val releases = "https://github.com/tcoe96096/krishansironline/releases"
private const val api = "https://api.github.com/repos/tcoe96096/krishansironline/releases?per_page=30"
private val tagPattern = Regex("^android-v([1-9][0-9]{0,8})$")
internal data class AndroidRelease(val code: Int, val link: String)

internal fun parseAndroidRelease(raw: String): AndroidRelease? {
    check(raw.length <= 1000000)
    return Json.parseToJsonElement(raw).jsonArray.mapNotNull { entry ->
        val row = entry as? JsonObject ?: return@mapNotNull null
        if (row["draft"] != JsonPrimitive(false)) return@mapNotNull null
        val tag = (row["tag_name"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
        val code = tagPattern.matchEntire(tag)?.groupValues?.get(1)?.toIntOrNull() ?: return@mapNotNull null
        val url = "$releases/download/$tag/KSOL.apk"
        val assets = row["assets"] as? JsonArray ?: return@mapNotNull null
        if (assets.none { asset ->
            val a = asset as? JsonObject ?: return@none false
            a["name"] == JsonPrimitive("KSOL.apk") &&
                a["browser_download_url"] == JsonPrimitive(url) &&
                a["state"] == JsonPrimitive("uploaded") &&
                ((a["size"] as? JsonPrimitive)?.longOrNull ?: 0) > 0
        }) return@mapNotNull null
        AndroidRelease(code, url)
    }.maxByOrNull { it.code }
}

internal class AndroidUpdates(val installedCode: Int, private val client: HttpClient) {
    var busy by mutableStateOf(false)
        private set
    var status by mutableStateOf("Checking the official KSOL release channel…")
        private set
    var available by mutableStateOf<AndroidRelease?>(null)
        private set
    suspend fun check() {
        if (busy) return
        busy = true
        try {
            val response = client.get(api) { header("Accept", "application/vnd.github+json") }
            check(response.status.isSuccess())
            val latest = parseAndroidRelease(response.bodyAsText())
            available = latest?.takeIf { it.code > installedCode }
            status = when {
                latest == null -> "No published Android release yet."
                latest.code <= installedCode -> "No newer published version."
                else -> "New build ${latest.code} available."
            }
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) { status = "Could not check updates. Try again." }
        finally { busy = false }
    }
}

@Composable
internal fun rememberAndroidUpdates(installedCode: Int?): AndroidUpdates? {
    if (installedCode == null) return null
    val client = remember(installedCode) { HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } }
    val updates = remember(installedCode, client) { AndroidUpdates(installedCode, client) }
    DisposableEffect(client) { onDispose { client.close() } }
    LaunchedEffect(updates) {
        while (true) {
            updates.check()
            delay(30 * 60 * 1000L)
        }
    }
    return updates
}

@Composable
internal fun AndroidUpdatePrompt(updates: AndroidUpdates?, allowPrompt: Boolean) {
    var dismissedCode by rememberSaveable { mutableStateOf(0) }
    val release = updates?.available ?: return
    var failed by remember(release.code) { mutableStateOf(false) }
    val uri = LocalUriHandler.current
    if (!allowPrompt || release.code <= dismissedCode) return
    AlertDialog(
        onDismissRequest = { dismissedCode = release.code },
        title = { Text("KSOL update available") },
        text = { Text(if (failed) "Could not open download. Try again or use Settings." else "Build ${release.code} is available. Your current build is ${updates?.installedCode}. Android will ask you to approve installation.") },
        confirmButton = { TextButton(onClick = {
            failed = runCatching { uri.openUri(release.link) }.isFailure
            if (!failed) dismissedCode = release.code
        }) { Text("Update now") } },
        dismissButton = { TextButton(onClick = { dismissedCode = release.code }) { Text("Later") } }
    )
}

@Composable
internal fun AndroidUpdatePanel(updates: AndroidUpdates) {
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    var openFailed by remember { mutableStateOf(false) }
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(KsolSpace.lg), verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
            Text("App updates", style = MaterialTheme.typography.titleLarge)
            Text("Installed build: ${updates.installedCode}", style = MaterialTheme.typography.bodySmall)
            Text(updates.status, style = MaterialTheme.typography.bodyMedium)
            Text("Checks automatically while the app is open.", style = MaterialTheme.typography.bodySmall)
            Button(enabled = !updates.busy, modifier = Modifier.fillMaxWidth(), onClick = {
                openFailed = false
                scope.launch { updates.check() }
            }) { Text(if (updates.busy) "Checking…" else "Check for updates") }
            updates.available?.let { release ->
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
