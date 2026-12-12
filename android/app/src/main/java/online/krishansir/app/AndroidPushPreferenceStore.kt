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
    override fun active() = PublicUpdateJob.active(context)
    override fun enable(value: Boolean, done: (Boolean) -> Unit) {
        if (value && Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            pending = done
            permission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        } else done(PublicUpdateJob.schedule(context, value))
    }
    private val prefs = context.applicationContext.getSharedPreferences("ksol_push_preferences",Context.MODE_PRIVATE)
    override fun read(): String? = prefs.getString("preferences_v1",null)
    override fun write(value: String): Boolean = prefs.edit().putString("preferences_v1",value).commit()
}
