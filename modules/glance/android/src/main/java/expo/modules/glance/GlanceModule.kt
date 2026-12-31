package expo.modules.glance

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

/** Hands the open session to a notification, and the current game to the widget. */
class GlanceModule : Module() {
  /** One thing after another, away from the threads that draw the app. */
  private val worker = Executors.newSingleThreadExecutor()
  private var sent: String? = null

  /** Kept here, because Android holds on to it only weakly. */
  private val onLock = SharedPreferences.OnSharedPreferenceChangeListener { _, key -> if (key == "isOn") apply() }

  private val context: Context? get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("Glance")

    /** Returns at once, so nothing else in the app waits for it. */
    Function("show") { json: String ->
      sent = json
      apply()
    }

    Function("canShare") { true }

    OnCreate {
      context?.let {
        lockOf(it).registerOnSharedPreferenceChangeListener(onLock)
        addShortcut(it)
      }
    }

    OnDestroy {
      context?.let { lockOf(it).unregisterOnSharedPreferenceChangeListener(onLock) }
      worker.shutdown()
    }

    // The player may just have allowed notifications.
    OnActivityEntersForeground { apply() }
  }

  /** In the menu of the app's icon. On the iPhone the Shortcuts app does this. */
  private fun addShortcut(context: Context) = runCatching {
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("gamejournal://memo")).setPackage(context.packageName)
    ShortcutManagerCompat.setDynamicShortcuts(
      context,
      listOf(
        ShortcutInfoCompat.Builder(context, "memo")
          .setShortLabel("Voice memo")
          .setIcon(IconCompat.createWithResource(context, context.applicationInfo.icon))
          .setIntent(open)
          .build()
      ),
    )
  }

  /** Owned by modules/app-lock. While it is on, no game or words leave the app. */
  private fun lockOf(context: Context) = context.getSharedPreferences("appLock", Context.MODE_PRIVATE)

  /** Saves what the app said last, and then brings the widget and the notification up to date with it. */
  private fun apply() {
    val json = sent ?: return
    val context = context ?: return
    if (worker.isShutdown) return
    worker.execute {
      runCatching {
        val content = Glance.save(context, json, lockOf(context).getBoolean("isOn", false))
        GameWidget.drawAll(context)
        if (content.isLive && content.clock?.isRunning == true) askOnce(context)
        SessionNotice.follow(context, content)
      }
    }
  }

  /** The first time a session starts, and never again: after that it is in Android's settings. */
  private fun askOnce(context: Context) {
    if (Build.VERSION.SDK_INT < 33) return
    val wish = Manifest.permission.POST_NOTIFICATIONS
    if (ContextCompat.checkSelfPermission(context, wish) == PackageManager.PERMISSION_GRANTED) return
    val marks = context.getSharedPreferences("glance", Context.MODE_PRIVATE)
    val activity = appContext.currentActivity ?: return
    if (marks.getBoolean("hasAsked", false)) return
    marks.edit().putBoolean("hasAsked", true).apply()
    activity.runOnUiThread { ActivityCompat.requestPermissions(activity, arrayOf(wish), 7_110) }
  }
}
