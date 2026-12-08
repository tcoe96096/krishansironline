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

internal class KsolApkTransfer(private val context: Context, private val installedCode: Int) : AndroidApkTransfer {
    private val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val prefs = context.getSharedPreferences("ksol_apk_transfer", Context.MODE_PRIVATE)
    private val lock = Mutex()
    private var verifiedFile: Triple<Int, Long, Long>? = null
    private val dir get() = File(requireNotNull(context.getExternalFilesDir(null)), "updates")
    private fun apk(code: Int) = File(dir, "KSOL-$code.apk")
    private fun recordCode() = prefs.getInt("code", 0)
    private fun recordId() = prefs.getLong("id", -1L)
    private fun clearRecord() {
        verifiedFile = null
        val code = recordCode()
        val id = recordId()
        if (id >= 0) runCatching { manager.remove(id) }
        if (code > 0) runCatching { apk(code).delete() }
        prefs.edit().clear().commit()
    }

    init {
        // Only our own updater files are removed, never account data or user downloads.
        runCatching {
            if (recordCode() in 1..installedCode) clearRecord()
            dir.listFiles()?.forEach { file ->
                val code = Regex("^KSOL-([0-9]+)[.]apk$").matchEntire(file.name)?.groupValues?.get(1)?.toIntOrNull()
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

    @Suppress("DEPRECATION")
    private fun verify(code: Int): Boolean {
        val file = apk(code)
        if (!file.isFile || file.length() <= 0) return false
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
            if (recordCode() != 0 && recordCode() != code) clearRecord()
            if (recordId() >= 0) {
                val status = manager.query(DownloadManager.Query().setFilterById(recordId())).use { cursor ->
                    if (cursor != null && cursor.moveToFirst()) cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) else DownloadManager.STATUS_FAILED
                }
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    val file = apk(code)
                    val stamp = Triple(code, file.length(), file.lastModified())
                    if (file.isFile && verifiedFile == stamp) return@withLock ApkTransferState.READY
                    if (verify(code)) {
                        verifiedFile = stamp
                        return@withLock ApkTransferState.READY
                    }
                    return@withLock ApkTransferState.INCOMPATIBLE
                } else if (status == DownloadManager.STATUS_FAILED) {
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
            val request = DownloadManager.Request(Uri.parse(url))
                .setTitle("KSOL app update")
                .setDescription("Downloading official APK")
                .setMimeType("application/vnd.android.package-archive")
                .setAllowedOverMetered(allowMobileData)
                .setAllowedOverRoaming(false)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(context, null, "updates/KSOL-$code.apk")
            if (!allowMobileData) request.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI)
            val id = manager.enqueue(request)
            prefs.edit().putInt("code", code).putLong("id", id).putBoolean("mobile", allowMobileData).commit()
            ApkTransferState.DOWNLOADING
        }
    }

    override suspend fun install(code: Int): String {
        val verified = withContext(Dispatchers.IO) { lock.withLock { recordCode() == code && verify(code) } }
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
