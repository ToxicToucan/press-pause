import ExpoModulesCore

/// Hands on what Siri, Shortcuts and the Action button asked for. ../app/AppShortcuts.swift leaves it in the
/// settings of the app, because the app may still be starting then.
public final class AppShortcutsModule: Module {
  /// The same name as in AppShortcuts.swift, which is a part of its own.
  private let wanted = "AppShortcuts.wanted"
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("AppShortcuts")

    Events("onWanted")

    OnCreate {
      self.observer = NotificationCenter.default.addObserver(
        forName: Notification.Name(self.wanted), object: nil, queue: .main
      ) { [weak self] _ in self?.sendEvent("onWanted", [:]) }
    }

    OnDestroy {
      if let observer = self.observer { NotificationCenter.default.removeObserver(observer) }
    }

    /// What was asked for and when, in milliseconds. Only once, and null when it was nothing.
    Function("take") { () -> [String: Any]? in
      let found = UserDefaults.standard.dictionary(forKey: self.wanted)
      if found != nil { UserDefaults.standard.removeObject(forKey: self.wanted) }
      return found
    }
  }
}
