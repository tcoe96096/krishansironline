package online.krishansir.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import kotlinx.coroutines.*
import online.krishansir.shared.PublicUpdateFeed

class PublicUpdateJob : JobService() {
    companion object {
        private const val ID = 4621
        private const val CHANNEL = "ksol_public_updates"
        private fun prefs(c: Context) = c.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE)
        private fun allowed(c: Context): Boolean {
            if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false
            return Build.VERSION.SDK_INT < 26 || c.getSystemService(NotificationManager::class.java)
                ?.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
        }
        private const val TOPICS = "selectedTopics"
        fun selection(c: Context): Set<String> =
            prefs(c).getStringSet(TOPICS, null)?.toSet() ?: PublicUpdateFeed.defaultTopics

        fun select(c: Context, next: Set<String>): Boolean {
            if (!PublicUpdateFeed.valid(next)) return false
            val previous = selection(c)
            if (next == previous) return true
            val edit = prefs(c).edit().putStringSet(TOPICS, next.toSet()).remove("lastFullCheck")
            // Newly enabled feeds start silently. Keep history for unchanged topics.
            for (key in PublicUpdateFeed.topics) {
                if (key !in next || key !in previous) edit.remove(key)
            }
            edit.apply()
            NotificationManagerCompat.from(c).cancel(ID)
            return true
        }

        fun optedIn(c: Context) = prefs(c).getBoolean("enabled", false)
        fun active(c: Context) = optedIn(c) && allowed(c)
        fun lastFullCheck(c: Context) = prefs(c).getLong("lastFullCheck", 0L)
        fun scheduled(c: Context): Boolean = runCatching {
            c.getSystemService(JobScheduler::class.java)?.allPendingJobs?.any { it.id == ID } == true
        }.getOrDefault(false)
        fun schedule(c: Context, enable: Boolean): Boolean = runCatching {
            val scheduler = c.getSystemService(JobScheduler::class.java)
            if (!enable) {
                val selected = selection(c)
                prefs(c).edit().clear().putStringSet(TOPICS, selected).apply()
                scheduler?.cancel(ID)
                NotificationManagerCompat.from(c).cancel(ID)
                return true
            }
            if (Build.VERSION.SDK_INT >= 26) {
                c.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
                    NotificationChannel(CHANNEL, "KSOL public updates", NotificationManager.IMPORTANCE_DEFAULT))
            }
            if (scheduler == null || !allowed(c)) return false
            val job = JobInfo.Builder(ID, ComponentName(c, PublicUpdateJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true).setPeriodic(3600000L).build()
            if (scheduler.schedule(job) != JobScheduler.RESULT_SUCCESS) return false
            prefs(c).edit().putBoolean("enabled", true).apply()
            true
        }.getOrDefault(false)
    }

    private var work: Job? = null
    override fun onStartJob(params: JobParameters): Boolean {
        if (!active(this)) return false
        val selected = selection(this)
        if (!PublicUpdateFeed.valid(selected)) return false
        work = CoroutineScope(Dispatchers.Main).launch {
            try {
                val feed = withContext(Dispatchers.IO) { PublicUpdateFeed.load(selected) }
                ensureActive()
                if (active(this@PublicUpdateJob) && selected == selection(this@PublicUpdateJob)) publish(feed, selected)
            } catch (e: CancellationException) { throw e }
              catch (_: Exception) { /* A periodic check will retry. */ }
            finally { if (isActive) jobFinished(params, false) }
        }
        return true
    }
    override fun onStopJob(params: JobParameters): Boolean {
        work?.cancel()
        work = null
        return false
    }
    override fun onDestroy() {
        work?.cancel()
        super.onDestroy()
    }

    private fun publish(feed: Map<String,List<String>>, selected: Set<String>) {
        val storage = prefs(this)
        val changes = storage.edit()
        val changed = mutableSetOf<String>()
        val labels = mutableListOf<String>()
        val hindi = java.util.Locale.getDefault().language == "hi"
        for ((key, ids) in feed) {
            if (key !in selected) continue
            val previous = storage.getString(key, null)
            val seen = previous?.let { raw ->
                val array = org.json.JSONArray(raw)
                List(array.length()) { array.getString(it) }
            }.orEmpty()
            if (key == "current_affairs") {
                val marker = ids.singleOrNull() ?: continue
                val last = seen.firstOrNull().orEmpty()
                if (PublicUpdateFeed.newsAdvanced(marker, last)) {
                    changed.add(key)
                    labels.add(if (hindi) "करेंट अफेयर्स" else "Current affairs")
                }
                if (marker > last) changes.putString(key, org.json.JSONArray(ids).toString())
                continue
            }
            val count = ids.distinct().count { it !in seen }
            if (previous != null && count > 0) {
                val title = when(key) {
                    "tests" -> if(hindi) "टेस्ट" else "Tests"
                    "study" -> if(hindi) "अध्ययन सामग्री" else "Study materials"
                    else -> if(hindi) "घोषणाएँ" else "Announcements"
                }
                changed.add(key)
                labels.add("$title: $count")
            }
            changes.putString(key, org.json.JSONArray((ids + seen).distinct().take(200)).toString())
        }
        if (labels.isNotEmpty()) {
            val open = PendingIntent.getActivity(this, ID,
                Intent(this, MainActivity::class.java).putExtra("ksol_public_topic", changed.singleOrNull() ?: "updates").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val message = labels.joinToString(" · ")
            val notice = NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(if(hindi) "KSOL · नए अपडेट" else "KSOL · New updates")
                .setContentText(message).setStyle(NotificationCompat.BigTextStyle().bigText(message))
                .setContentIntent(open).setAutoCancel(true).build()
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                != android.content.pm.PackageManager.PERMISSION_GRANTED) return
            NotificationManagerCompat.from(this).notify(ID, notice)
        }
        if (PublicUpdateFeed.complete(selected, feed.keys)) {
            changes.putLong("lastFullCheck", System.currentTimeMillis())
        }
        changes.apply()
    }
}
