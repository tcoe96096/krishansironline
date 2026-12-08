package online.krishansir.app

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import online.krishansir.shared.AndroidApkTransfer
import online.krishansir.shared.ApkTransferState
import java.io.File
import java.security.MessageDigest

internal class KsolApkTransfer(private val context: Context, private val installedCode: Int) : AndroidApkTransfer {
    private val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val prefs = context.getSharedPreferences("ksol_apk_transfer", Context.MODE_PRIVATE)
    private val lock = Mutex()
    private data class VerifiedFiles(val code: Int, val apkSize: Long, val apkModified: Long,
        val checksumSize: Long, val checksumModified: Long)
    private var verifiedFile: VerifiedFiles? = null
    private val dir get() = File(requireNotNull(context.getExternalFilesDir(null)), "updates")
    private fun apk(code: Int) = File(dir, "KSOL-$code.apk")
    private fun recordCode() = prefs.getInt("code", 0)
    private fun checksum(code: Int) = File(dir, "KSOL-$code.apk.sha256")
    private fun recordId() = prefs.getLong("id", -1L)
    private fun checksumId() = prefs.getLong("checksum_id", -1L)
    private fun status(id: Long): Int = manager.query(DownloadManager.Query().setFilterById(id)).use { cursor ->
        if (cursor != null && cursor.moveToFirst()) cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        else DownloadManager.STATUS_FAILED
    }
    private fun stamp(code: Int): VerifiedFiles {
        val file = apk(code)
        val digest = checksum(code)
        return VerifiedFiles(code, file.length(), file.lastModified(), digest.length(), digest.lastModified())
    }
    private fun clearRecord() {
        verifiedFile = null
        val code = recordCode()
        val id = recordId()
        val digestId = checksumId()
        if (id >= 0) runCatching { manager.remove(id) }
        if (digestId >= 0) runCatching { manager.remove(digestId) }
        if (code > 0) {
            runCatching { apk(code).delete() }
            runCatching { checksum(code).delete() }
        }
        prefs.edit().clear().commit()
    }

    init {
        // Only our own updater files are removed, never account data or user downloads.
        runCatching {
            if (recordCode() in 1..installedCode) clearRecord()
            dir.listFiles()?.forEach { file ->
                val code = Regex("^KSOL-([0-9]+)[.]apk([.]sha256)?$").matchEntire(file.name)?.groupValues?.get(1)?.toIntOrNull()
                if (code != null && code <= installedCode && file.isFile) file.delete()
            }
        }
    }

    private fun network(): Pair<Boolean, Boolean> {
        val caps = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
        val online = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        val wifi = online && caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true &&
            !connectivity.isActiveNetworkMetered
        return online to wifi
    }
    private fun official(code: Int, url: String) =
        code > installedCode && url == "https://github.com/tcoe96096/krishansironline/releases/download/android-v$code/KSOL.apk"

    @Suppress("DEPRECATION")
    private fun version(info: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

    @Suppress("DEPRECATION")
    private fun signers(info: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures
        return signatures.orEmpty().map { it.toCharsString() }.toSet()
    }

    private fun matchesChecksum(code: Int): Boolean {
        val digestFile = checksum(code)
        val file = apk(code)
        if (!digestFile.isFile || digestFile.length() !in 1L..256L ||
            !file.isFile || file.length() !in 1L..536870912L) return false
        val raw = digestFile.inputStream().use { input ->
            val buffer = ByteArray(257)
            var n = 0
            while (n < buffer.size) {
                val read = input.read(buffer, n, buffer.size - n)
                if (read < 0) break
                n += read
            }
            if (n == buffer.size) return false
            String(buffer, 0, n, Charsets.US_ASCII)
        }
        val expected = Regex("^([a-fA-F0-9]{64})  KSOL[.]apk\\r?\\n?$")
            .matchEntire(raw)?.groupValues?.get(1)?.lowercase() ?: return false
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(65536)
            var total = 0L
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                total += read
                if (total > 536870912L) return false
                digest.update(buffer, 0, read)
            }
        }
        val actual = digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xff) }
        return actual == expected
    }

    @Suppress("DEPRECATION")
    private fun verify(code: Int): Boolean {
        val file = apk(code)
        if (!matchesChecksum(code)) return false
        val pm = context.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val archive = pm.getPackageArchiveInfo(file.absolutePath, flags) ?: return false
        val current = pm.getPackageInfo(context.packageName, flags)
        val currentSigners = signers(current)
        return archive.packageName == context.packageName && version(archive) == code.toLong() &&
            code > installedCode && currentSigners.isNotEmpty() && signers(archive) == currentSigners
    }

    override suspend fun prepare(code: Int, url: String, allowMobileData: Boolean, retry: Boolean): ApkTransferState = withContext(Dispatchers.IO) {
        lock.withLock {
            if (!official(code, url)) return@withLock ApkTransferState.FAILED
            val (online, wifi) = network()
            if (recordCode() != 0 && (recordCode() != code || recordId() < 0 || checksumId() < 0)) clearRecord()
            if (recordId() >= 0 && checksumId() >= 0) {
                val status = status(recordId())
                val digestStatus = status(checksumId())
                if (status == DownloadManager.STATUS_SUCCESSFUL && digestStatus == DownloadManager.STATUS_SUCCESSFUL) {
                    val currentStamp = stamp(code)
                    if (apk(code).isFile && checksum(code).isFile && verifiedFile == currentStamp) return@withLock ApkTransferState.READY
                    if (verify(code) && stamp(code) == currentStamp) {
                        verifiedFile = currentStamp
                        return@withLock ApkTransferState.READY
                    }
                    if (!retry && !allowMobileData) return@withLock ApkTransferState.INCOMPATIBLE
                    clearRecord()
                } else if (status == DownloadManager.STATUS_FAILED || digestStatus == DownloadManager.STATUS_FAILED) {
                    if (!retry && !allowMobileData) return@withLock ApkTransferState.FAILED
                    clearRecord()
                } else if (allowMobileData && !wifi && !prefs.getBoolean("mobile", false)) {
                    // Replace a Wi-Fi-only request only after explicit user consent.
                    clearRecord()
                } else {
                    return@withLock if (!online) ApkTransferState.OFFLINE
                    else if (!wifi && !prefs.getBoolean("mobile", false)) ApkTransferState.WAITING_WIFI
                    else ApkTransferState.DOWNLOADING
                }
            }
            if (!online) return@withLock ApkTransferState.OFFLINE
            if (!wifi && !allowMobileData) return@withLock ApkTransferState.WAITING_WIFI
            dir.mkdirs()
            apk(code).delete()
            checksum(code).delete()
            fun request(link: String, name: String, mime: String) = DownloadManager.Request(Uri.parse(link))
                .setTitle("KSOL app update")
                .setDescription("Downloading official release files")
                .setMimeType(mime)
                .setAllowedOverMetered(allowMobileData)
                .setAllowedOverRoaming(false)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(context, null, "updates/" + name)
                .apply { if (!allowMobileData) setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI) }
            var id = -1L
            var digestId = -1L
            try {
                id = manager.enqueue(request(url, "KSOL-$code.apk", "application/vnd.android.package-archive"))
                digestId = manager.enqueue(request("$url.sha256", "KSOL-$code.apk.sha256", "text/plain"))
                check(prefs.edit().putInt("code", code).putLong("id", id).putLong("checksum_id", digestId)
                    .putBoolean("mobile", allowMobileData).commit())
                ApkTransferState.DOWNLOADING
            } catch (_: Exception) {
                if (id >= 0) runCatching { manager.remove(id) }
                if (digestId >= 0) runCatching { manager.remove(digestId) }
                clearRecord()
                ApkTransferState.FAILED
            }
        }
    }

    override suspend fun install(code: Int): String {
        val verified = withContext(Dispatchers.IO) { lock.withLock { recordCode() == code && recordId() >= 0 && checksumId() >= 0 &&
            status(recordId()) == DownloadManager.STATUS_SUCCESSFUL && status(checksumId()) == DownloadManager.STATUS_SUCCESSFUL &&
            verify(code) } }
        if (!verified) return "APK verification failed. The existing app was not changed."
        return withContext(Dispatchers.Main) {
            if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
                context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))
                "Allow installation from KSOL, then return to Settings and choose Install update."
            } else {
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.updates", apk(code))
                context.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                "Follow Android's installation instructions. The downloaded file is retained until the update succeeds."
            }
        }
    }
}
