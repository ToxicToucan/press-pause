package expo.modules.applock

import android.app.Application
import android.content.Context
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/** Starts the lock with the app, before JavaScript runs, or the journal would be in sight for a moment. */
class AppLockPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context?) =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) = AppLock.start(application)
    })
}
