import ActivityKit
import ExpoModulesCore
import UIKit
import WidgetKit

/// What the app sends after each save. See src/state/glance.ts.
private struct Sent: Decodable {
  struct Cover: Decodable {
    /// A JPEG in base64.
    var data: String
    var x: Double
    var y: Double
    var zoom: Double
  }
  var content: GlanceContent
  var cover: Cover?
  var isLive: Bool
  var isNamedWhenLocked: Bool
}

/// Hands the open session to the Island and the Lock Screen, and the current game to the widget.
public final class GlanceModule: Module {
  private static let lastStarted = "glance.lastStarted"
  /// Owned by modules/app-lock. While it is on, no game or words leave the app.
  private static let lockKey = "appLock.isOn"

  private let queue = DispatchQueue(label: "glance")
  private var sent: Sent?
  private var wasLocked = false
  private var observer: NSObjectProtocol?
  /// Changes to the activity, one after another.
  private var changes: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("Glance")

    /// Returns at once, so nothing else in the app waits for iOS.
    Function("show") { (json: String) in
      self.queue.async {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .millisecondsSince1970
        guard let sent = try? decoder.decode(Sent.self, from: Data(json.utf8)) else { return }
        self.sent = sent
        self.apply()
      }
    }

    /// Whether the widget can be told about the game. Not when the app was signed without an app group.
    Function("canShare") { SharedFolder.url != nil }

    OnCreate {
      self.observer = NotificationCenter.default.addObserver(
        forName: UserDefaults.didChangeNotification, object: nil, queue: nil
      ) { [weak self] _ in
        guard let self else { return }
        self.queue.async {
          if self.isLocked != self.wasLocked { self.apply() }
        }
      }
    }

    OnDestroy {
      if let observer = self.observer { NotificationCenter.default.removeObserver(observer) }
    }
  }

  private var isLocked: Bool { UserDefaults.standard.bool(forKey: Self.lockKey) }

  /// Brings the widget and the live timer up to date. While the app is locked they get no game and no words.
  private func apply() {
    guard let sent else { return }
    wasLocked = isLocked
    var content = sent.content
    if wasLocked {
      content.gameId = nil
      content.title = nil
      content.nextLabel = nil
      content.next = nil
      content.scene = nil
    }
    save(content, cover: wasLocked ? nil : sent.cover)

    let clock = sent.isLive ? content.clock : nil
    let state = clock.map {
      SessionAttributes.ContentState(
        gameId: content.gameId, title: content.title, isNamedWhenLocked: sent.isNamedWhenLocked,
        clock: $0, light: content.light, dark: content.dark)
    }
    let before = changes
    changes = Task {
      await before?.value
      await Self.follow(state)
    }
  }

  // MARK: Widget

  /// Writes what the widget shows, and has it drawn again only when something in it changed.
  private func save(_ content: GlanceContent, cover: Sent.Cover?) {
    guard let folder = SharedFolder.url else { return }
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    guard let data = try? encoder.encode(content) else { return }
    let picture = cover.flatMap(Self.cut)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let isNew = Self.replace(folder.appendingPathComponent(SharedFolder.contentFile), with: data)
    let isNewCover = Self.replace(folder.appendingPathComponent(SharedFolder.coverFile), with: picture)
    if isNew || isNewCover { WidgetCenter.shared.reloadAllTimelines() }
  }

  /// False when the file already said that.
  private static func replace(_ file: URL, with data: Data?) -> Bool {
    let old = try? Data(contentsOf: file)
    guard old != data else { return false }
    if let data {
      try? data.write(to: file, options: .atomic)
    } else {
      try? FileManager.default.removeItem(at: file)
    }
    return true
  }

  /// The part of the cover the player chose, in the shape and size the widget needs. Widgets get little memory.
  private static func cut(_ cover: Sent.Cover) -> Data? {
    guard let data = Data(base64Encoded: cover.data), let image = UIImage(data: data), image.size.width > 0
    else { return nil }
    let box = CGSize(width: 240, height: 320)
    let scale = max(box.width / image.size.width, box.height / image.size.height) * max(cover.zoom, 1)
    let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    return UIGraphicsImageRenderer(size: box, format: format).jpegData(withCompressionQuality: 0.85) { _ in
      image.draw(
        in: CGRect(
          x: (box.width - size.width) * cover.x, y: (box.height - size.height) * cover.y,
          width: size.width, height: size.height))
    }
  }

  // MARK: Island and Lock Screen

  /// Starts only for a timer that is on, and once for each stretch of playing: iOS ends an activity after
  /// eight hours, and the player can swipe it away. Pausing keeps it, with the time standing still.
  private static func follow(_ state: SessionAttributes.ContentState?) async {
    let shown = Activity<SessionAttributes>.activities.filter {
      $0.activityState == .active || $0.activityState == .stale
    }
    guard let state else {
      for activity in shown { await activity.end(nil, dismissalPolicy: .immediate) }
      return
    }
    let content = ActivityContent(state: state, staleDate: state.clock.asksAt)
    for extra in shown.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
    if let activity = shown.first {
      if activity.content.state != state { await activity.update(content) }
      UserDefaults.standard.set(state.clock.id, forKey: lastStarted)
    } else if state.clock.isRunning, UserDefaults.standard.string(forKey: lastStarted) != state.clock.id {
      // Fails when the player turned Live Activities off. The app itself works the same then.
      guard (try? Activity.request(attributes: SessionAttributes(), content: content)) != nil else { return }
      UserDefaults.standard.set(state.clock.id, forKey: lastStarted)
    }
  }
}
