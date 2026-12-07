package online.krishansir.app

import android.content.Context
import online.krishansir.shared.notifications.PushPreferenceStore

class AndroidPushPreferenceStore(context: Context): PushPreferenceStore {
    private val prefs = context.applicationContext.getSharedPreferences("ksol_push_preferences",Context.MODE_PRIVATE)
    override fun read(): String? = prefs.getString("preferences_v1",null)
    override fun write(value: String): Boolean = prefs.edit().putString("preferences_v1",value).commit()
}
