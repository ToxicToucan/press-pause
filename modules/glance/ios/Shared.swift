import ActivityKit
import Foundation

// Both the app and its widget extension compile this file. plugins/with-glance.js copies it over.

/// The time of the open session.
struct GlanceClock: Codable, Hashable {
  /// Names one stretch of playing, so an Island the player swiped away stays away until the next one.
  var id: String
  var isRunning: Bool
  /// When it would have started if there had been no pauses.
  var countsFrom: Date
  /// Seconds, for while it is paused.
  var length: Double
  /// From here on the app asks whether the player is still playing.
  var asksAt: Date?
}

/// Colors of the player's theme, such as "#15151c".
struct GlanceColors: Codable, Hashable {
  var background: String
  var surface: String
  var header: String
  var line: String
  /// A game's name, on `surface`.
  var title: String
  /// Around the box with its name.
  var edge: String
  var shadow: String
  var text: String
  var textMuted: String
  var accent: String
  var playing: String
  var onPlaying: String
  var paused: String
  var onPaused: String
  /// The same two where they show on the black of the Island.
  var playingOnBlack: String
  var pausedOnBlack: String
  /// Dark sky, light sky, glow and foreground of the pixel art.
  var scene: [String]
}

/// What the widget shows. The game and its words are missing when there is none or the app is locked.
struct GlanceContent: Codable, Hashable {
  var gameId: String?
  var title: String?
  var nextLabel: String?
  var next: String?
  var clock: GlanceClock?
  /// The game's pixel art, a shade from 0 to 3 for each cell. Missing when it has a cover of its own.
  var scene: String?
  var light: GlanceColors
  var dark: GlanceColors
}

/// The system matches the app's activity with the extension's by the name of this type.
struct SessionAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var gameId: String?
    var title: String?
    /// Anyone can read a locked phone, so the name shows there only when the player says so.
    var isNamedWhenLocked: Bool
    var clock: GlanceClock
    var light: GlanceColors
    var dark: GlanceColors
  }
}

/// The folder that the app and the widget share.
enum SharedFolder {
  static let contentFile = "glance.json"
  static let coverFile = "cover.jpg"

  /// Nil when whoever signed the app gave it no app group. The widget then can't know the game.
  /// Other apps signed the same way may use the same group, so the files get a folder of their own.
  static let url: URL? = {
    let configured = Bundle.main.object(forInfoDictionaryKey: "GlanceGroup") as? String
    let granted = SignedGroups.read()
    let own = granted.filter { $0 == configured }
    let candidates = own + granted.sorted() + [configured].compactMap { $0 }
    for group in candidates where !group.contains("*") {
      if let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) {
        return container.appendingPathComponent("game-journal-glance", isDirectory: true)
      }
    }
    return nil
  }()

  static func readContent() -> GlanceContent? {
    guard let url, let data = try? Data(contentsOf: url.appendingPathComponent(contentFile)) else { return nil }
    return try? JSONDecoder().decode(GlanceContent.self, from: data)
  }
}

/// A sideloading tool gives the app the groups of its own certificate, under other names than ours, and
/// may take the provisioning profile out. The signature inside the running program always has the real ones.
private enum SignedGroups {
  static func read() -> [String] {
    guard
      let file = Bundle.main.executableURL,
      let data = try? Data(contentsOf: file, options: .mappedIfSafe),
      let entitlements = entitlements(in: data),
      let list = try? PropertyListSerialization.propertyList(from: entitlements, format: nil) as? [String: Any]
    else { return [] }
    return list["com.apple.security.application-groups"] as? [String] ?? []
  }

  private static func entitlements(in data: Data) -> Data? {
    func number(_ offset: Int, bigEndian: Bool) -> Int? {
      guard offset >= 0, offset + 4 <= data.count else { return nil }
      let bytes = (0..<4).map { UInt32(data[data.startIndex + offset + (bigEndian ? $0 : 3 - $0)]) }
      return Int(bytes.reduce(0) { $0 << 8 | $1 })
    }
    // A file with several kinds of code starts with a list of them. The last is as good as any.
    var start = 0
    if number(0, bigEndian: true) == 0xcafe_babe, let count = number(4, bigEndian: true), count > 0, count < 16 {
      guard let offset = number(8 + (count - 1) * 20 + 8, bigEndian: true) else { return nil }
      start = offset
    }
    guard number(start, bigEndian: false) == 0xfeed_facf, let commands = number(start + 16, bigEndian: false)
    else { return nil }
    var command = start + 32
    for _ in 0..<commands {
      guard let kind = number(command, bigEndian: false), let size = number(command + 4, bigEndian: false), size >= 8
      else { return nil }
      if kind == 0x1d, let offset = number(command + 8, bigEndian: false) {
        let signature = start + offset
        guard number(signature, bigEndian: true) == 0xfade_0cc0, let count = number(signature + 8, bigEndian: true)
        else { return nil }
        for index in 0..<min(count, 64) {
          guard
            number(signature + 12 + index * 8, bigEndian: true) == 5,
            let place = number(signature + 16 + index * 8, bigEndian: true),
            let length = number(signature + place + 4, bigEndian: true), length > 8,
            signature + place + length <= data.count
          else { continue }
          return Data(data[(data.startIndex + signature + place + 8)..<(data.startIndex + signature + place + length)])
        }
        return nil
      }
      command += size
    }
    return nil
  }
}
