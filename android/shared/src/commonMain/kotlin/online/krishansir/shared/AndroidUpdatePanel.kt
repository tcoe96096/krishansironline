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
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.*

private const val releases = "https://github.com/tcoe96096/krishansironline/releases"
private const val api = "https://api.github.com/repos/tcoe96096/krishansironline/releases?per_page=30"
private val tagPattern = Regex("^android-v([1-9][0-9]{0,8})$")
internal data class AndroidRelease(val code: Int, val link: String)

internal fun parseAndroidRelease(raw: String): AndroidRelease? {
    check(raw.length <= 1000000)
    return Json.parseToJsonElement(raw).jsonArray.mapNotNull { entry ->
        val row = entry as? JsonObject ?: return@mapNotNull null
        // The owner-approved release workflow publishes verified APKs as GitHub prereleases.
        // Drafts remain excluded; exact asset paths, checksum and device signing checks still apply.
        if (row["draft"] != JsonPrimitive(false)) return@mapNotNull null
        val tag = (row["tag_name"] as? JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
        val code = tagPattern.matchEntire(tag)?.groupValues?.get(1)?.toIntOrNull() ?: return@mapNotNull null
        val url = "$releases/download/$tag/KSOL.apk"
        val assets = row["assets"] as? JsonArray ?: return@mapNotNull null
        if (code < 3) return@mapNotNull null
        fun validAsset(name: String, expectedUrl: String): Boolean {
            val matching = assets.mapNotNull { it as? JsonObject }.filter { it["name"] == JsonPrimitive(name) }
            val a = matching.singleOrNull() ?: return false
            return a["browser_download_url"] == JsonPrimitive(expectedUrl) &&
                a["state"] == JsonPrimitive("uploaded") &&
                ((a["size"] as? JsonPrimitive)?.longOrNull ?: 0) > 0
        }
        if (!validAsset("KSOL.apk", url) || !validAsset("KSOL.apk.sha256", "$url.sha256")) return@mapNotNull null
        AndroidRelease(code, url)
    }.maxByOrNull { it.code }
}

enum class ApkTransferState { WAITING_WIFI, DOWNLOADING, READY, FAILED, OFFLINE, INCOMPATIBLE }
interface AndroidApkTransfer {
    suspend fun prepare(code: Int, url: String, allowMobileData: Boolean, retry: Boolean = false): ApkTransferState
    suspend fun install(code: Int): String
}

internal class AndroidUpdates(val installedCode: Int, private val client: HttpClient, private val transfer: AndroidApkTransfer?) {
    var transferState by mutableStateOf<ApkTransferState?>(null)
        private set
    var transferMessage by mutableStateOf("")
        private set
    private val transferLock = Mutex()
    suspend fun prepare(manual: Boolean = false, retry: Boolean = false) {
        transferLock.withLock {
            val release = available ?: return@withLock
            val downloader = transfer ?: return@withLock
            try {
                val next = downloader.prepare(release.code, release.link, manual, retry)
                if (available?.code == release.code) transferState = next
            } catch (e: CancellationException) { throw e }
              catch (_: Exception) { transferState = ApkTransferState.FAILED }
        }
    }
    private val installLock = Mutex()
    suspend fun install() = installLock.withLock {
        val code = available?.code ?: return@withLock
        if (busy) return@withLock
        // Require an authoritative fresh release listing before launching the OS installer.
        check()
        if (available?.code != code || !releaseVerified) {
            transferMessage = "The release could not be confirmed. Check for updates again."
            return@withLock
        }
        transferMessage = try { transfer?.install(code) ?: "Installer unavailable." }
            catch (e: CancellationException) { throw e }
            catch (_: Exception) { "Could not open Android installer. Try again." }
    }
    var releaseVerified by mutableStateOf(false)
        private set
    var busy by mutableStateOf(false)
        private set
    var status by mutableStateOf("Checking the official KSOL release channel…")
        private set
    var available by mutableStateOf<AndroidRelease?>(null)
        private set
    suspend fun check() {
        if (busy) return
        busy = true
        releaseVerified = false
        try {
            val response = client.get(api) { header("Accept", "application/vnd.github+json") }
            check(response.status.isSuccess())
            val latest = parseAndroidRelease(response.bodyAsText())
            val newer = latest?.takeIf { it.code > installedCode }
            if (newer?.code != available?.code) { transferState = null; transferMessage = "" }
            available = newer
            releaseVerified = true
            status = when {
                latest == null -> "No published Android release yet."
                latest.code <= installedCode -> "No newer published version."
                else -> "New build ${latest.code} available."
            }
        } catch (e: CancellationException) { throw e }
          catch (_: Exception) {
              available = null
              transferState = null
              transferMessage = ""
              status = "Could not verify the official release. Try again."
          }
        finally { busy = false }
    }
}

@Composable
internal fun rememberAndroidUpdates(installedCode: Int?, transfer: AndroidApkTransfer?, foreground: Boolean): AndroidUpdates? {
    if (installedCode == null) return null
    val client = remember(installedCode) { HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    } }
    val updates = remember(installedCode, client, transfer) { AndroidUpdates(installedCode, client, transfer) }
    DisposableEffect(client) { onDispose { client.close() } }
    LaunchedEffect(updates, foreground) {
        if (!foreground) return@LaunchedEffect
        var retryDelay = 60000L
        while (true) {
            updates.check()
            if (updates.releaseVerified) {
                retryDelay = 60000L
                delay(30 * 60 * 1000L)
            } else {
                delay(retryDelay)
                retryDelay = (retryDelay * 2).coerceAtMost(15 * 60 * 1000L)
            }
        }
    }
    LaunchedEffect(updates, updates.available?.code, foreground) {
        if (foreground && updates.available != null) while (true) {
            if (updates.releaseVerified) updates.prepare()
            delay(when (updates.transferState) {
                ApkTransferState.DOWNLOADING -> 4000L
                ApkTransferState.OFFLINE, ApkTransferState.WAITING_WIFI -> 15000L
                ApkTransferState.READY, ApkTransferState.FAILED, ApkTransferState.INCOMPATIBLE -> 60000L
                null -> 10000L
            })
        }
    }
    return updates
}

@Composable
internal fun AndroidUpdatePrompt(updates: AndroidUpdates?, allowPrompt: Boolean) {
    var dismissedCode by rememberSaveable { mutableStateOf(0) }
    var dismissedStage by rememberSaveable { mutableStateOf("") }
    val release = updates?.available ?: return
    val stage = updates.transferState ?: return
    val scope = rememberCoroutineScope()
    if (!allowPrompt || stage !in listOf(ApkTransferState.WAITING_WIFI, ApkTransferState.READY)) return
    if (release.code == dismissedCode && stage.name == dismissedStage) return
    val ready = stage == ApkTransferState.READY
    val dismiss = { dismissedCode = release.code; dismissedStage = stage.name }
    AlertDialog(
        onDismissRequest = dismiss,
        title = { Text(if (ready) "KSOL update downloaded" else "KSOL update available") },
        text = { Text(if (ready) "The verified APK is ready. Install when you have finished your work. Android may request permission."
            else "Wi-Fi is not available. Wait for Wi-Fi, or approve downloading this update using mobile data. Data charges may apply.") },
        confirmButton = { TextButton(onClick = {
            dismiss()
            scope.launch { if (ready) updates.install() else updates.prepare(manual = true) }
        }) { Text(if (ready) "Install now" else "Use mobile data") } },
        dismissButton = { TextButton(onClick = dismiss) { Text(if (ready) "Later" else "Wait for Wi-Fi") } }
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
            Text("Checks on app open and return. Auto-download on unmetered Wi-Fi. Mobile data and Android installation require your permission.", style = MaterialTheme.typography.bodySmall)
            Button(enabled = !updates.busy, modifier = Modifier.fillMaxWidth(), onClick = {
                openFailed = false
                scope.launch { updates.check(); updates.prepare() }
            }) { Text(if (updates.busy) "Checking…" else "Check for updates") }
            updates.available?.let {
                when(updates.transferState) {
                    ApkTransferState.WAITING_WIFI -> {
                        Text("Waiting for Wi-Fi. Mobile data may incur charges.")
                        OutlinedButton(onClick = { scope.launch { updates.prepare(true) } }, modifier = Modifier.fillMaxWidth()) { Text("Download using mobile data") }
                    }
                    ApkTransferState.DOWNLOADING -> { LinearProgressIndicator(Modifier.fillMaxWidth()); Text("Downloading update…") }
                    ApkTransferState.READY -> Button(onClick = { scope.launch { updates.install() } }, modifier = Modifier.fillMaxWidth()) { Text("Install update") }
                    ApkTransferState.FAILED -> {
                        Text("Download failed. Retry on Wi-Fi, or explicitly permit mobile data.")
                        OutlinedButton(onClick = { scope.launch { updates.prepare(retry = true) } }, modifier = Modifier.fillMaxWidth()) { Text("Retry on Wi-Fi only") }
                        TextButton(onClick = { scope.launch { updates.prepare(manual = true, retry = true) } }, modifier = Modifier.fillMaxWidth()) { Text("Retry using mobile data") }
                    }
                    ApkTransferState.OFFLINE -> Text("No internet. Waiting for Wi-Fi.")
                    ApkTransferState.INCOMPATIBLE -> {
                        Text("APK checksum, signing certificate or version could not be verified. Do not uninstall or delete your data.", color = MaterialTheme.colorScheme.error)
                        OutlinedButton(onClick = { scope.launch { updates.prepare(retry = true) } }, modifier = Modifier.fillMaxWidth()) { Text("Re-download on Wi-Fi only") }
                        TextButton(onClick = { scope.launch { updates.prepare(manual = true, retry = true) } }, modifier = Modifier.fillMaxWidth()) { Text("Re-download using mobile data") }
                    }
                    null -> Text("Preparing update…")
                }
                if (updates.transferMessage.isNotBlank()) Text(updates.transferMessage, style = MaterialTheme.typography.bodySmall)
                Text("Downloaded APK is removed after a successful update when KSOL next opens. Account data is not deleted.", style = MaterialTheme.typography.bodySmall)
            }
            TextButton(onClick = { openFailed = runCatching { uri.openUri(releases) }.isFailure }) { Text("Official release page") }
            if (openFailed) Text("Could not open release page.", color = MaterialTheme.colorScheme.error)
        }
    }
}
