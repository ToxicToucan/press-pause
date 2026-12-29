package expo.modules.glance

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * The open session as a silent notification with a running clock, in place of the iPhone's Island. Android counts
 * the time by itself, so nothing runs while the app is closed. From Android 16 on it can stand beside the clock at
 * the top of the screen.
 */
internal object SessionNotice {
  private const val channel = "session"
  private const val number = 1
  private const val lastStarted = "lastStarted"

  /** Starts only for a timer that is on, and once for each stretch of playing. Pausing keeps it. */
  fun follow(context: Context, glance: Glance) {
    val notices = NotificationManagerCompat.from(context)
    val clock = glance.clock
    if (!glance.isLive || clock == null) return notices.cancel(number)
    if (!notices.areNotificationsEnabled()) return
    val marks = context.getSharedPreferences("glance", Context.MODE_PRIVATE)
    val isShown = notices.activeNotifications.any { it.id == number }
    if (!isShown && (!clock.isRunning || marks.getString(lastStarted, null) == clock.id)) return
    notices.createNotificationChannel(
      NotificationChannelCompat.Builder(channel, NotificationManagerCompat.IMPORTANCE_LOW)
        .setName("Session timer")
        .setShowBadge(false)
        .build()
    )
    try {
      notices.notify(number, draw(context, glance, clock))
      marks.edit().putString(lastStarted, clock.id).apply()
    } catch (_: SecurityException) {
      // Turned off in this very moment. The app itself works the same then.
    }
  }

  private fun draw(context: Context, glance: Glance, clock: Glance.Clock): Notification {
    val open = PendingIntent.getActivity(
      context, number, Glance.link(context, glance.gameId),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val state = if (clock.isRunning) "Playing" else "Paused at ${Glance.describe(clock.length)}"

    fun notice(name: String?) = NotificationCompat.Builder(context, channel)
      .setSmallIcon(if (clock.isRunning) R.drawable.glance_play else R.drawable.glance_pause)
      .setContentTitle(name ?: state)
      .setContentText(if (name == null) null else state)
      .setColor(glance.dark["accent"])
      .setWhen(clock.countsFrom)
      .setShowWhen(clock.isRunning)
      .setUsesChronometer(clock.isRunning)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
      .setContentIntent(open)

    return notice(glance.title)
      .setLargeIcon(picture(context, glance))
      .setRequestPromotedOngoing(true)
      // Anyone can read a locked phone, so the name shows there only when the player says so.
      .setVisibility(
        if (glance.isNamedWhenLocked) NotificationCompat.VISIBILITY_PUBLIC else NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(notice(null).build())
      .build()
  }

  private fun picture(context: Context, glance: Glance): Bitmap? {
    val cover = Glance.readCover(context)
    if (cover != null) return Bitmap.createBitmap(cover, 0, 0, cover.width, cover.width)
    val art = glance.scene?.let { GamePicture.paint(it, glance.dark.scene) } ?: return null
    val subject = Bitmap.createBitmap(art, art.width - art.height, 0, art.height, art.height)
    return Bitmap.createScaledBitmap(subject, art.height * 4, art.height * 4, false)
  }
}
