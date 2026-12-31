import SwiftUI
import UIKit
import WidgetKit

@main
/// Everything this extension has: the widget, and the timer in the Island and on the Lock Screen.
struct GlanceWidgets: WidgetBundle {
  var body: some Widget {
    GameWidget()
    SessionActivity()
  }
}

/// The current game and what's next, in the player's own words. It shows only what the app last saved.
struct GameWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "current-game", provider: GameProvider()) { entry in
      GameView(entry: entry)
    }
    .configurationDisplayName("Current game")
    .description("The game you're playing and what's next.")
    .supportedFamilies([.systemSmall, .systemMedium])
    .contentMarginsDisabled()
  }
}

/// What the widget shows from one moment on.
struct GameEntry: TimelineEntry {
  let date: Date
  let content: GlanceContent?
  var cover: UIImage?
}

/// iOS asks this for what to draw, and when.
struct GameProvider: TimelineProvider {
  func placeholder(in context: Context) -> GameEntry { GameEntry(date: .now, content: .example) }

  func getSnapshot(in context: Context, completion: @escaping (GameEntry) -> Void) {
    let saved = read(at: .now)
    completion(context.isPreview && saved.content?.title == nil ? placeholder(in: context) : saved)
  }

  /// The app asks for a new one after each change, and iOS counts the time by itself.
  func getTimeline(in context: Context, completion: @escaping (Timeline<GameEntry>) -> Void) {
    let now = read(at: .now)
    var entries = [now]
    if let clock = now.content?.clock, clock.isRunning, let asksAt = clock.asksAt, asksAt > now.date {
      entries.append(GameEntry(date: asksAt, content: now.content, cover: now.cover))
    }
    completion(Timeline(entries: entries, policy: .never))
  }

  private func read(at date: Date) -> GameEntry {
    GameEntry(date: date, content: SharedFolder.readContent(), cover: SharedFolder.readCover())
  }
}

/// The game's picture with the time on it, and what's next in a box like the ones people talk in in old games.
struct GameView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.colorScheme) private var scheme
  let entry: GameEntry

  /// Tinted and clear Home Screens draw everything in one color, so nothing may sit on a fill.
  private var isFlat: Bool { mode != .fullColor }
  private var isWide: Bool { family == .systemMedium }
  private var content: GlanceContent { entry.content ?? .empty }
  private var colors: GlanceColors { scheme == .dark ? content.dark : content.light }
  private var picture: GamePicture { GamePicture(cover: entry.cover, scene: content.scene, colors: colors) }
  private func color(_ hex: String) -> Color { isFlat ? .primary : Color(hex: hex) }

  var body: some View {
    GeometryReader { place in
      let picture = picture
      VStack(alignment: .leading, spacing: 8) {
        if let clock = content.clock { chip(clock) }
        Spacer(minLength: 0)
        words
          .frame(
            // The subject of the picture, or the cover, stays in sight beside it.
            maxWidth: isWide && !isFlat && !picture.isEmpty ? place.size.width * 0.6 : .infinity,
            alignment: .leading)
      }
      // A small one needs the room for its words. The shadows take the rest on the right.
      .padding(EdgeInsets(top: 13, leading: isWide ? 12 : 10, bottom: 15, trailing: isWide ? 15 : 13))
      .frame(width: place.size.width, height: place.size.height, alignment: .topLeading)
      .background { if !isFlat { backdrop(picture, height: place.size.height) } }
    }
    .foregroundStyle(color(colors.text))
    .widgetURL(link(to: content.gameId))
    .background(Color(hex: colors.background), whenFlat: isFlat)
  }

  /// The cover or the pixel art behind the words.
  @ViewBuilder private func backdrop(_ picture: GamePicture, height: CGFloat) -> some View {
    if let cover = picture.cover {
      if isWide {
        // A cover is tall, so a wide widget shows it whole on a blurred copy, as the app does.
        ZStack(alignment: .trailing) {
          FilledImage(image: cover).blur(radius: 14, opaque: true).overlay(Color.black.opacity(0.25))
          FilledImage(image: cover)
            .frame(width: (height - 30) * 0.75, height: height - 30)
            .border(Color(hex: colors.line), width: 2)
            .background { Color(hex: colors.shadow).offset(x: 3, y: 3) }
            .padding(.trailing, 18)
        }
        .privacySensitive()
      } else {
        FilledImage(image: cover, alignment: .top).privacySensitive()
      }
    } else if let art = isWide ? picture.art : picture.corner {
      FilledImage(image: art, isPixels: true, alignment: .trailing)
    }
  }

  /// The state and the time, as on a banner in the app.
  private func chip(_ clock: GlanceClock) -> some View {
    HStack(spacing: 7) {
      StateIcon(isRunning: clock.isRunning, colors: colors, size: 16, isFlat: isFlat)
      ClockText(clock: clock)
        .font(.pixel(11))
        .minimumScaleFactor(0.7)
        // A counting text takes all the room it can get.
        .frame(width: clock.isLong ? 52 : 38, alignment: .leading)
    }
    .padding(.leading, 3)
    .padding(.trailing, 6)
    .frame(height: 24)
    .windowed(colors, line: colors.line, depth: 3, isFlat: isFlat)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(describeState(clock, isOld: clock.asksAt.map { entry.date >= $0 } ?? false))
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: isWide ? 5 : 2) {
      if let title = content.title {
        Text(title)
          .font(.pixel(isWide || content.next == nil ? 16.5 : 11))
          .foregroundStyle(color(colors.title))
          .lineLimit(content.next == nil ? 3 : 1)
          .minimumScaleFactor(0.8)
          .privacySensitive()
        if let next = content.next {
          Text(next)
            .font(.note)
            .lineLimit(3)
            .fixedSize(horizontal: false, vertical: true)
            .privacySensitive()
            .accessibilityLabel([content.nextLabel, next].compactMap { $0 }.joined(separator: ": "))
        }
      } else {
        PixelMark(isPaused: true).fill(color(colors.accent)).frame(width: 28, height: 32).padding(.bottom, 6)
        // Without a shared folder opening the app changes nothing here, so it is only a way in.
        Text(SharedFolder.url == nil ? "Open \(appName)" : "Open \(appName) to see your game here.").font(.note)
      }
    }
    .padding(.horizontal, isWide ? 12 : 8)
    .padding(.vertical, isWide ? 10 : 7)
    .frame(maxWidth: .infinity, alignment: .leading)
    .windowed(colors, line: colors.edge, depth: 4, isFlat: isFlat)
    .accessibilityElement(children: .combine)
  }
}

extension View {
  /// The edge and hard shadow of a window in the app.
  fileprivate func windowed(_ colors: GlanceColors, line: String, depth: CGFloat, isFlat: Bool) -> some View {
    background { if !isFlat { Color(hex: colors.surface) } }
      .overlay { Rectangle().strokeBorder(isFlat ? Color.primary : Color(hex: line), lineWidth: 2) }
      .background { if !isFlat { Color(hex: colors.shadow).offset(x: depth, y: depth) } }
  }
}

extension View {
  /// From iOS 17 on, the system wants to know which part is the background.
  @ViewBuilder fileprivate func background(_ color: Color, whenFlat isFlat: Bool) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      background(color)
    }
  }
}

extension GlanceContent {
  /// Midnight and Beige, the app's own colors, until it has sent the player's.
  static let empty = GlanceContent(
    light: GlanceColors(
      background: "#cbc3ae", surface: "#f3eee1", header: "#e0d9c7", line: "#26221c", title: "#26221c",
      edge: "#26221c", shadow: "#26221c", text: "#26221c", textMuted: "#4f493d", accent: "#b23a24",
      playing: "#b23a24", onPlaying: "#ffffff", paused: "#4f493d", onPaused: "#f3eee1",
      playingOnBlack: "#ffffff", pausedOnBlack: "#cbc3ae",
      scene: ["#2f5a5c", "#8fb3a2", "#f6e7b4", "#26221c"]),
    dark: GlanceColors(
      background: "#15151c", surface: "#202029", header: "#2c2c38", line: "#777790", title: "#91bded",
      edge: "#91bded", shadow: "#08080c", text: "#e8e6f0", textMuted: "#adabbd", accent: "#91bded",
      playing: "#91bded", onPlaying: "#15151c", paused: "#adabbd", onPaused: "#202029",
      playingOnBlack: "#91bded", pausedOnBlack: "#adabbd",
      scene: ["#1b2733", "#5a7f8f", "#efe3c0", "#101218"]))

  /// The sample game, for the page where widgets are picked.
  static var example: GlanceContent {
    var content = empty
    content.title = "Lantern Hollow"
    content.nextLabel = "Next"
    content.next = "Ask the ferryman about the moon symbol"
    return content
  }
}
