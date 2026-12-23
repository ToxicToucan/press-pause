import ExpoModulesCore

public final class AppLockModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppLock")

    Events("onChange")

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        AppLock.shared.onChange = { isOn, isLocked in
          self?.sendEvent("onChange", ["isOn": isOn, "isLocked": isLocked])
        }
        AppLock.shared.start()
      }
    }

    Function("isOn") { AppLock.shared.isOn }

    Function("isLocked") { AppLock.shared.isLocked }

    /// What the iPhone would ask for: "Face ID", "Touch ID", "passcode", or "none" without a passcode.
    Function("asksFor") { AppLock.asksFor() }

    /// The colors and words of the page that covers the app. Kept, because it shows before the app has started.
    Function("dress") { (look: [String: String]) in
      DispatchQueue.main.async { AppLock.shared.dress(look) }
    }

    /// Asks for Face ID first, both ways. Says "yes", "no", "noPasscode" or "failed".
    AsyncFunction("setOn") { (isOn: Bool, reason: String, promise: Promise) in
      AppLock.shared.setOn(isOn, reason: reason) { promise.resolve($0.rawValue) }
    }.runOnQueue(.main)
  }
}
