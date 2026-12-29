package expo.modules.sharein

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.util.concurrent.ConcurrentLinkedQueue

/** What other apps shared, until JavaScript asks for it. */
internal val arrived = ConcurrentLinkedQueue<Intent>()

private fun take(intent: Intent?) {
  if (intent?.action != Intent.ACTION_SEND && intent?.action != Intent.ACTION_SEND_MULTIPLE) return
  // Opening the app again from the list of recent apps brings the old one back.
  if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
  arrived.add(Intent(intent))
}

/** Hears of it before JavaScript runs. */
class ShareInPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?) =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
        if (savedInstanceState == null) take(activity?.intent)
      }

      override fun onNewIntent(intent: Intent?): Boolean {
        take(intent)
        return false
      }
    })
}
