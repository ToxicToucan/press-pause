import SwiftUI

extension Color {
  /// From "#15151c".
  init(hex: String) {
    let value = UInt32(hex.dropFirst(), radix: 16) ?? 0
    self.init(
      red: Double(value >> 16 & 0xff) / 255, green: Double(value >> 8 & 0xff) / 255, blue: Double(value & 0xff) / 255)
  }
}

extension Font {
  /// The app's own letters. They keep their pixels in steps of 11.
  static func pixel(_ size: CGFloat) -> Font { .custom("DepartureMono-Regular", size: size) }
  /// For the player's own words. Sharp at 16 and 20 only.
  static let note = Font.custom("Fusion-Pixel-12px-Prop-ja-Regular", fixedSize: 16)
}

/// The app's pause and play signs, 14 by 16 pixels. The same outlines as pause-mark.tsx.
struct PixelMark: Shape {
  let isPaused: Bool

  private static let bookmark = "h6 v16 h-1 v-1 h-1 v-1 h-2 v1 h-1 v1 h-1"
  private static let play =
    "h2 v1 h1 v1 h2 v1 h1 v1 h2 v1 h1 v1 h2 v1 h1 v2 h-1 v1 h-2 v1 h-1 v1 h-2 v1 h-1 v1 h-2 v1 h-1 v1 h-2"

  func path(in rect: CGRect) -> Path {
    let pixel = min(rect.width / 14, rect.height / 16)
    let origin = CGPoint(x: rect.midX - pixel * 7, y: rect.midY - pixel * 8)
    var path = Path()
    func draw(_ steps: String, from x: CGFloat) {
      var point = CGPoint(x: origin.x + x * pixel, y: origin.y)
      path.move(to: point)
      for step in steps.split(separator: " ") {
        let length = CGFloat(Double(step.dropFirst()) ?? 0) * pixel
        if step.hasPrefix("h") { point.x += length } else { point.y += length }
        path.addLine(to: point)
      }
      path.closeSubpath()
    }
    if isPaused {
      draw(Self.bookmark, from: 0)
      draw(Self.bookmark, from: 8)
    } else {
      draw(Self.play, from: 1)
    }
    return path
  }
}

/// The sign on its color, as beside the timer in the app: the theme's accent for playing, its gray for paused.
struct StateIcon: View {
  let isRunning: Bool
  let colors: GlanceColors
  var size: CGFloat = 26
  /// Leaves out the fill where the system draws everything in one color.
  var isFlat = false
  /// In the Island, where the colors of a light theme can be too dark.
  var isOnBlack = false

  var body: some View {
    let ink = isOnBlack ? Color.black : Color(hex: isRunning ? colors.onPlaying : colors.onPaused)
    let fill =
      isOnBlack
      ? (isRunning ? colors.playingOnBlack : colors.pausedOnBlack) : (isRunning ? colors.playing : colors.paused)
    return PixelMark(isPaused: !isRunning)
      .fill(isFlat ? Color.primary : ink)
      .frame(width: size * 0.54, height: size * 0.62)
      .frame(width: size, height: size)
      .background { if !isFlat { Color(hex: fill) } }
      .accessibilityHidden(true)
  }
}

/// The time of the session. iOS counts it, so the app doesn't have to run.
struct ClockText: View {
  let clock: GlanceClock

  var body: some View {
    Group {
      if clock.isRunning {
        Text(clock.countsFrom, style: .timer)
      } else {
        Text(Self.describe(clock.length))
      }
    }
    .monospacedDigit()
    .lineLimit(1)
  }

  /// "1:02:09" or "2:09", the way iOS writes a timer.
  static func describe(_ length: Double) -> String {
    let seconds = max(0, Int(length))
    let end = String(format: "%02d", seconds % 60)
    return seconds < 3600
      ? "\(seconds / 60):\(end)" : "\(seconds / 3600):\(String(format: "%02d", seconds / 60 % 60)):\(end)"
  }
}

extension GlanceClock {
  /// Has an hour in it, or gets there soon: nothing draws this again until the next save.
  var isLong: Bool { isRunning ? Date.now.timeIntervalSince(countsFrom) > 1800 : length >= 3600 }
}

/// Playing, Paused or Still playing?, the same words as in timer.tsx.
func describeState(_ clock: GlanceClock, isOld: Bool) -> String {
  clock.isRunning ? (isOld ? "Still playing?" : "Playing") : "Paused"
}

let appName =
  (Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String) ?? "Game Journal"

/// Opens the game, or the app when there is none. The scheme is the app's own and never changes.
func link(to gameId: String?) -> URL? {
  URL(string: gameId.map { "gamejournal://game/\($0)" } ?? "gamejournal://")
}
