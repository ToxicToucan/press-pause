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
  static let url = SharedGroup.container?.appendingPathComponent("game-journal-glance", isDirectory: true)

  static func readContent() -> GlanceContent? {
    guard let url, let data = try? Data(contentsOf: url.appendingPathComponent(contentFile)) else { return nil }
    return try? JSONDecoder().decode(GlanceContent.self, from: data)
  }
}
