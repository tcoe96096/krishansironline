package online.krishansir.app

import android.content.Context
import online.krishansir.shared.notifications.PushPreferenceStore

import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import online.krishansir.shared.notifications.BackgroundNoticeControl

class AndroidPushPreferenceStore(private val context: ComponentActivity): PushPreferenceStore, BackgroundNoticeControl {
    private var pending: ((Boolean) -> Unit)? = null
    private val permission = context.registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val callback = pending
        pending = null
        if (callback != null) callback(granted && PublicUpdateJob.schedule(context, true))
    }
    override fun topics() = PublicUpdateJob.selection(context)
    override fun selectTopics(next: Set<String>) = PublicUpdateJob.select(context, next)
    override fun optedIn() = PublicUpdateJob.optedIn(context)
    override fun scheduled() = PublicUpdateJob.scheduled(context)
    override fun lastCheck(): String? = PublicUpdateJob.lastFullCheck(context).takeIf { it > 0 }?.let {
        java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.SHORT, java.text.DateFormat.SHORT)
            .format(java.util.Date(it))
    }
    override fun openSettings(): Boolean = runCatching {
        val intent = if (Build.VERSION.SDK_INT >= 26) {
            android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
        } else {
            android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.fromParts("package", context.packageName, null))
        }
        context.startActivity(intent)
        true
    }.getOrDefault(false)
    override fun active() = PublicUpdateJob.active(context)
    override fun enable(value: Boolean, done: (Boolean) -> Unit) {
        if (value && Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            pending = done
            try { permission.launch(android.Manifest.permission.POST_NOTIFICATIONS) }
            catch (_: Exception) { pending = null; done(false) }
        } else done(PublicUpdateJob.schedule(context, value))
    }
    private val prefs = context.applicationContext.getSharedPreferences("ksol_push_preferences",Context.MODE_PRIVATE)
    override fun read(): String? = prefs.getString("preferences_v1",null)
    override fun write(value: String): Boolean = prefs.edit().putString("preferences_v1",value).commit()
}
