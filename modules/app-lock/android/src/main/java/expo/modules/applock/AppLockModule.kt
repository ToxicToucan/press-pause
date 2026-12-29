package expo.modules.applock

import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The same functions as on the iPhone. src/state/app-lock.ts uses them. */
class AppLockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AppLock")

    Events("onChange")

    OnCreate {
      AppLock.onChange = { isOn, isLocked -> sendEvent("onChange", mapOf("isOn" to isOn, "isLocked" to isLocked)) }
    }

    OnDestroy { AppLock.onChange = null }

    Function("isOn") { AppLock.isOn }

    Function("isLocked") { AppLock.isLocked }

    /** What the phone would ask for, or "none" when it has no screen lock. */
    Function("asksFor") { AppLock.asksFor() }

    Function("dress") { look: Map<String, String> -> AppLock.dress(look) }

    /** Asks first, both ways. Says "yes", "no", "noPasscode" or "failed". */
    AsyncFunction("setOn") { isOn: Boolean, reason: String, promise: Promise ->
      AppLock.setOn(isOn, reason) { promise.resolve(it) }
    }.runOnQueue(Queues.MAIN)
  }
}
