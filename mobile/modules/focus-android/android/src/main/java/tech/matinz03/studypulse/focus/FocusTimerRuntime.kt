package tech.matinz03.studypulse.focus

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.os.Build
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.IOException
import java.net.URL
import javax.net.ssl.HttpsURLConnection

internal const val SITE_ORIGIN = "https://study.matinz03.tech"

internal class FocusTimerRuntime(private val context: Context) {
  private val preferences = context.getSharedPreferences("focus_timer_runtime", Context.MODE_PRIVATE)
  private val alarms = context.getSystemService(AlarmManager::class.java)
  val alerts = FocusTimerAlert(context)

  private fun parseJson(raw: String?): JSONObject? = raw?.let { runCatching { JSONObject(it) }.getOrNull() }
  private fun current(): JSONObject? = parseJson(preferences.getString("timer", null))
  fun result(): String? = preferences.getString("result", null)

  fun receive(value: JSONObject) = synchronized(lock) {
    val timer = FocusTimer.parse(value) ?: return@synchronized
    val current = current()
    val key = value.optString("timerId")
    val control = value.optJSONObject("control")
    val revision = control?.optLong("revision") ?: 0L
    val localRevision = current?.optJSONObject("control")?.optLong("revision") ?: 0L
    val previousResult = parseJson(result())
    if (key.isNotEmpty() && previousResult?.optString("id") == key &&
        previousResult.optLong("revision") > revision && timer.status != "idle") return@synchronized
    if (key.isNotEmpty() && current?.optString("timerId") == key && localRevision > revision && timer.status != "idle") return@synchronized

    if (timer.status == "idle") {
      val oldTimer = current?.let(FocusTimer::parse)
      if (oldTimer != null && oldTimer.status == "running" && oldTimer.endsAt in 1..System.currentTimeMillis()) {
        expire()
      } else {
        clear()
      }
      return@synchronized
    }

    if (timer.status == "running" && timer.endsAt in 1..System.currentTimeMillis()) {
      expire()
      return@synchronized
    }
    save(value, timer)
  }

  private fun save(value: JSONObject, timer: FocusTimer) {
    if (!preferences.edit().putString("timer", value.toString()).commit()) return
    render(value, timer)
  }

  fun refresh() = synchronized(lock) {
    val value = current() ?: return@synchronized
    val timer = FocusTimer.parse(value) ?: return@synchronized
    if (timer.status == "running" && timer.endsAt in 1..System.currentTimeMillis()) expire()
    else render(value, timer)
  }

  @SuppressLint("ScheduleExactAlarm")
  private fun render(value: JSONObject, timer: FocusTimer) {
    val deadline = timer.endsAt - System.currentTimeMillis()
    if (timer.status == "running" && deadline > 0) {
      val trigger = SystemClock.elapsedRealtime() + deadline
      try {
        alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, trigger, expiryIntent())
      } catch (_: SecurityException) {
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, trigger, expiryIntent())
      }
    } else {
      alarms.cancel(expiryIntent())
    }
    val controlled = value.optJSONObject("control")?.optString("capability")?.isNotEmpty() == true
    alerts.show(timer, if (controlled) value.optString("timerId") else "")
  }

  fun expire() = synchronized(lock) {
    val value = current() ?: return@synchronized
    val timer = FocusTimer.parse(value) ?: return@synchronized
    if (timer.status != "running" || timer.endsAt <= 0) return@synchronized
    if (timer.endsAt > System.currentTimeMillis()) {
      render(value, timer)
      return@synchronized
    }
    val key = value.optString("timerId")
    val revision = value.optJSONObject("control")?.optLong("revision") ?: 0L
    val outcome = JSONObject().put("id", key).put("revision", maxOf(revision + 1, timer.endsAt))
      .put("status", "expired").put("elapsedSec", value.optLong("targetSec"))
      .put("targetSec", value.optLong("targetSec"))
    if (clear(outcome)) alerts.complete()
  }

  private fun clear(outcome: JSONObject? = null): Boolean {
    val editor = preferences.edit().remove("timer")
    if (outcome != null) editor.putString("result", outcome.toString())
    if (!editor.commit()) return false
    alarms.cancel(expiryIntent())
    alerts.dismiss()
    return true
  }

  fun request(key: String, action: String) = synchronized(lock) {
    val value = current() ?: return@synchronized
    if (key != value.optString("timerId")) return@synchronized
    val control = value.optJSONObject("control") ?: return@synchronized
    val work = OneTimeWorkRequestBuilder<FocusTimerActionWorker>()
      .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      .setInputData(Data.Builder()
        .putString("id", key).putString("action", action).putLong("revision", control.optLong("revision")).build())
      .apply {
        if (Build.VERSION.SDK_INT >= 31) setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
      }.build()
    WorkManager.getInstance(context).enqueueUniqueWork("focus-$key-${control.optLong("revision")}-$action", ExistingWorkPolicy.KEEP, work)
      .result.get(8, java.util.concurrent.TimeUnit.SECONDS)
  }

  fun actionControl(id: String, revision: Long): JSONObject? = synchronized(lock) {
    val value = current() ?: return@synchronized null
    if (value.optString("timerId") != id) return@synchronized null
    value.optJSONObject("control")?.takeIf { it.optLong("revision") == revision }
  }

  fun applyAction(id: String, expectedRevision: Long, snapshot: JSONObject) = synchronized(lock) {
    val value = current() ?: return@synchronized
    val control = value.optJSONObject("control") ?: return@synchronized
    if (value.optString("timerId") != id || snapshot.optString("id") != id ||
        snapshot.optLong("revision") < expectedRevision) return@synchronized
    val currentRevision = control.optLong("revision")
    if (snapshot.optLong("revision") < currentRevision) return@synchronized

    when (val status = snapshot.optString("status")) {
      "finished" -> clear(snapshot)
      "expired" -> if (clear(snapshot)) alerts.complete()
      "paused", "running" -> {
        if (snapshot.optLong("revision") == currentRevision) return@synchronized
        val elapsed = snapshot.optLong("elapsedSec")
        val target = snapshot.optLong("targetSec")
        val start = snapshot.optLong("startedAtMs") - elapsed * 1_000
        control.put("revision", snapshot.optLong("revision"))
        value.put("status", status).put("startedAt", start).put("targetSec", target)
          .put("endsAt", if (target > 0) start + target * 1_000 else 0)
          .put("elapsedSeconds", elapsed).put("remainingSeconds", (target - elapsed).coerceAtLeast(0))
        val timer = FocusTimer.parse(value) ?: return@synchronized
        if (preferences.edit().putString("result", snapshot.toString()).putString("timer", value.toString()).commit()) {
          render(value, timer)
        }
      }
    }
  }

  private fun expiryIntent(): PendingIntent = PendingIntent.getBroadcast(
    context, 303, Intent(context, FocusTimerReceiver::class.java).setAction("focus.expire"),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  companion object {
    private val lock = Any()
  }
}

class FocusTimerReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val runtime = FocusTimerRuntime(context.applicationContext)
    if (intent.action == "focus.expire") {
      runtime.expire()
      return
    }
    val action = intent.action?.removePrefix("focus.") ?: return
    if (action !in setOf("pause", "resume", "extend", "finish")) return
    val key = intent.getStringExtra("timerId") ?: return
    // Keep the receiver alive until WorkManager commits the request.
    val pending = goAsync()
    Thread {
      try { runCatching { runtime.request(key, action) } } finally { pending.finish() }
    }.start()
  }
}

class FocusTimerActionWorker(context: Context, parameters: WorkerParameters) : Worker(context, parameters) {
  override fun doWork(): Result {
    val runtime = FocusTimerRuntime(applicationContext)
    val id = inputData.getString("id") ?: return Result.failure()
    val action = inputData.getString("action") ?: return Result.failure()
    val revision = inputData.getLong("revision", 0)
    val control = runtime.actionControl(id, revision) ?: return Result.success()
    return try {
      val connection = URL("$SITE_ORIGIN/api/timer/android/action").openConnection() as HttpsURLConnection
      try {
        connection.requestMethod = "POST"
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 8_000
        connection.readTimeout = 8_000
        connection.doOutput = true
        connection.setRequestProperty("Authorization", "Bearer ${control.getString("capability")}")
        connection.setRequestProperty("Content-Type", "application/json")
        val body = JSONObject().put("action", action).put("revision", revision).toString()
        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        if (status >= 500 || status == 429) return Result.retry()
        if (status != 200) return Result.failure()
        val snapshot = connection.inputStream.bufferedReader().use { JSONObject(it.readText()) }
        runtime.applyAction(id, revision, snapshot)
        Result.success()
      } finally {
        connection.disconnect()
      }
    } catch (_: IOException) {
      Result.retry()
    }
  }
}
