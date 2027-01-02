import AppIntents
import Foundation

// What Siri, Shortcuts and the Action button can ask for. Xcode only finds these in the app itself, so
// plugins/with-app-shortcuts.js puts this file there. Each one leaves a note for the app and opens it, and
// src/components/sharing/siri-opener.tsx does the rest. Nothing of the journal is in here or goes to Siri.

@available(iOS 16.0, *)
private func leave(_ what: String) {
  // The same name as in AppShortcutsModule.swift, which is a part of its own.
  let wanted = "AppShortcuts.wanted"
  UserDefaults.standard.set(["what": what, "at": Date().timeIntervalSince1970 * 1000] as [String: Any], forKey: wanted)
  NotificationCenter.default.post(name: Notification.Name(wanted), object: nil)
}

@available(iOS 16.0, *)
struct ReadRecapIntent: AppIntent {
  static let title: LocalizedStringResource = "Read My Recap"
  static let description = IntentDescription("Reads where you left off in the game you're playing.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    leave("recap")
    return .result()
  }
}

@available(iOS 16.0, *)
struct AddNoteIntent: AppIntent {
  static let title: LocalizedStringResource = "Add a Note"
  static let description = IntentDescription("Listens, and types up what you say about the game you're playing.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    leave("note")
    return .result()
  }
}

@available(iOS 16.0, *)
struct StartTimerIntent: AppIntent {
  static let title: LocalizedStringResource = "Start My Timer"
  static let description = IntentDescription("Starts a session of the game you're playing, or goes on with one.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    leave("start")
    return .result()
  }
}

@available(iOS 16.0, *)
struct PauseTimerIntent: AppIntent {
  static let title: LocalizedStringResource = "Pause My Timer"
  static let description = IntentDescription("Stops the clock. Your session stays open.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    leave("pause")
    return .result()
  }
}

@available(iOS 16.0, *)
struct EndSessionIntent: AppIntent {
  static let title: LocalizedStringResource = "End My Session"
  static let description = IntentDescription("Stops the clock and asks where you stopped.")
  static let openAppWhenRun = true

  @MainActor
  func perform() async throws -> some IntentResult {
    leave("end")
    return .result()
  }
}

@available(iOS 16.0, *)
struct PressPauseShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: ReadRecapIntent(),
      phrases: ["Read my recap in \(.applicationName)", "Where was I in \(.applicationName)"],
      shortTitle: "Read my recap",
      systemImageName: "play.circle"
    )
    AppShortcut(
      intent: AddNoteIntent(),
      phrases: ["Add a note in \(.applicationName)", "Add a note to \(.applicationName)"],
      shortTitle: "Add a note",
      systemImageName: "mic"
    )
    AppShortcut(
      intent: StartTimerIntent(),
      phrases: ["Start my timer in \(.applicationName)", "Start my session in \(.applicationName)"],
      shortTitle: "Start my timer",
      systemImageName: "timer"
    )
    AppShortcut(
      intent: PauseTimerIntent(),
      phrases: ["Pause my timer in \(.applicationName)"],
      shortTitle: "Pause my timer",
      systemImageName: "pause.circle"
    )
    AppShortcut(
      intent: EndSessionIntent(),
      phrases: ["End my session in \(.applicationName)", "I'm done in \(.applicationName)"],
      shortTitle: "End my session",
      systemImageName: "stop.circle"
    )
  }
}
