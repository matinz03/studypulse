package tech.matinz03.studypulse.focus

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import org.json.JSONObject
import java.util.Locale

internal data class FocusTimer(
  val status: String,
  val title: String,
  val startedAt: Long,
  val endsAt: Long,
  val elapsedSeconds: Long,
  val remainingSeconds: Long,
) {
  companion object {
    fun parse(value: JSONObject): FocusTimer? {
      if (value.optString("type") != "focus-timer") return null
      val status = value.optString("status")
      if (status !in setOf("idle", "paused", "running")) return null
      val startedAt = value.optLong("startedAt")
      val endsAt = value.optLong("endsAt")
      val now = System.currentTimeMillis()
      if (status == "running" && (startedAt <= 0 || startedAt > now + 5_000 ||
            (endsAt != 0L && (endsAt <= startedAt || endsAt > now + 86_400_000)))) return null
      return FocusTimer(status, value.optString("title").take(32).ifBlank { "Focus" },
        startedAt, endsAt, value.optLong("elapsedSeconds").coerceAtLeast(0),
        value.optLong("remainingSeconds").coerceAtLeast(0))
    }
  }
}

internal class FocusTimerAlert(private val context: Context) {
  private val notifications = context.getSystemService(NotificationManager::class.java)
  private val id = 301
  private val channelId = "studypulse-focus-timer"

  fun permissionGranted(): Boolean = Build.VERSION.SDK_INT < 33 ||
    context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

  @SuppressLint("MissingPermission")
  fun show(timer: FocusTimer, timerId: String = "") {
    val countdown = timer.endsAt > 0
    val remaining = timer.endsAt - System.currentTimeMillis()
    if (timer.status == "idle" || (timer.status == "running" && countdown && remaining <= 0)) {
      notifications.cancel(id)
      return
    }
    if (!permissionGranted() || !notifications.areNotificationsEnabled()) return
    if (Build.VERSION.SDK_INT >= 26) {
      notifications.createNotificationChannel(NotificationChannel(channelId, "Focus timer", NotificationManager.IMPORTANCE_LOW))
    }

    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, channelId) else Notification.Builder(context)
    builder.setSmallIcon(R.drawable.ic_focus_timer)
      .setContentTitle("StudyPulse Â· ${timer.title}")
      .setContentIntent(openFocus())
      .setOnlyAlertOnce(true)
      .setOngoing(true)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setCategory(Notification.CATEGORY_PROGRESS)
    if (timer.status == "running") {
      builder.setContentText(if (countdown) "Focus countdown" else "Focus time elapsed")
        .setWhen(if (countdown) timer.endsAt else timer.startedAt)
        .setShowWhen(true)
        .setUsesChronometer(true)
        .setChronometerCountDown(countdown)
      if (countdown && Build.VERSION.SDK_INT >= 26) builder.setTimeoutAfter(remaining)
    } else {
      val seconds = if (countdown) timer.remainingSeconds else timer.elapsedSeconds
      val clock = String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60)
      builder.setShowWhen(false).setContentText(if (countdown) "Paused Â· $clock remaining" else "Paused Â· $clock elapsed")
    }
    if (timerId.isNotBlank()) {
      if (timer.status == "running") builder.addAction(action(timerId, "pause", "Pause"))
      else builder.addAction(action(timerId, "resume", "Resume"))
      if (countdown) builder.addAction(action(timerId, "extend", "+5 min"))
      builder.addAction(action(timerId, "finish", "Finish"))
    }
    if (Build.VERSION.SDK_INT >= 36) {
      // The base Android 16 SDK predates the public builder setter.
      builder.addExtras(Bundle().apply { putBoolean("android.requestPromotedOngoing", true) })
    }

    val notification = builder.build()
    if (Build.VERSION.SDK_INT >= 36 &&
        !notification.hasPromotableCharacteristics()) {
      // Early Android 16 builds require the colorized attribute for Live Updates.
      val compatible = builder.setColorized(true).build()
      if (compatible.hasPromotableCharacteristics()) {
        notifications.notify(id, compatible)
        return
      }
    }
    notifications.notify(id, notification)
  }
  private fun action(timerId: String, verb: String, label: String): Notification.Action {
    val intent = Intent(context, FocusTimerReceiver::class.java).setAction("focus.$verb")
      .setData(Uri.parse("studypulse://timer/$timerId/$verb"))
      .putExtra("timerId", timerId)
    val pending = PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    return Notification.Action.Builder(null, label, pending).build()
  }

  private fun openFocus(): PendingIntent {
    val link = Intent(Intent.ACTION_VIEW, Uri.parse("studypulse://focus")).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    return PendingIntent.getActivity(context, id, link, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  fun dismiss() {
    notifications.cancel(id)
  }

  @SuppressLint("MissingPermission")
  fun complete() {
    if (!permissionGranted() || !notifications.areNotificationsEnabled()) return
    val completionChannel = "studypulse-focus-complete"
    val tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    if (Build.VERSION.SDK_INT >= 26) {
      val audio = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()
      val channel = NotificationChannel(completionChannel, "Focus timer completion", NotificationManager.IMPORTANCE_DEFAULT)
      channel.setSound(tone, audio)
      channel.enableVibration(true)
      notifications.createNotificationChannel(channel)
    }
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, completionChannel)
    else Notification.Builder(context).setSound(tone).setVibrate(longArrayOf(0, 180, 90, 180))
    builder.setSmallIcon(R.drawable.ic_focus_timer).setContentTitle("StudyPulse · Time’s up")
      .setContentText("Your Focus timer is complete.").setOnlyAlertOnce(true)
      .setContentIntent(openFocus()).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE)
    if (Build.VERSION.SDK_INT >= 26) builder.setTimeoutAfter(8_000)
    notifications.notify(302, builder.build())
  }

}
