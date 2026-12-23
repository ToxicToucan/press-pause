import SwiftUI
import UIKit
import WidgetKit

@main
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

struct GameEntry: TimelineEntry {
  let date: Date
  let content: GlanceContent?
  var cover: UIImage?
}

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
    let cover = SharedFolder.url.flatMap {
      UIImage(contentsOfFile: $0.appendingPathComponent(SharedFolder.coverFile).path)
    }
    return GameEntry(date: date, content: SharedFolder.readContent(), cover: cover)
  }
}

struct GameView: View {
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.colorScheme) private var scheme
  let entry: GameEntry

  /// Tinted and clear Home Screens draw everything in one color, so nothing may sit on a fill.
  private var isFlat: Bool { mode != .fullColor }
  private var content: GlanceContent { entry.content ?? .empty }
  private var colors: GlanceColors { scheme == .dark ? content.dark : content.light }
  private func color(_ hex: String) -> Color { isFlat ? .primary : Color(hex: hex) }

  var body: some View {
    VStack(spacing: 0) {
      bar
      Rectangle().fill(color(colors.line)).frame(height: 1)
      HStack(alignment: .top, spacing: 12) {
        if family == .systemMedium, content.title != nil { picture }
        words
      }
      .padding(12)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    .foregroundStyle(color(colors.text))
    .widgetURL(link(to: content.gameId))
    .background(Color(hex: colors.surface), whenFlat: isFlat)
  }

  /// A window's title bar, as in the app.
  private var bar: some View {
    HStack(spacing: 6) {
      if let clock = content.clock {
        StateIcon(isRunning: clock.isRunning, colors: colors, size: 18, isFlat: isFlat)
        Text(describeState(clock, isOld: clock.asksAt.map { entry.date >= $0 } ?? false))
          .lineLimit(1).minimumScaleFactor(0.7)
        Spacer(minLength: 0)
        ClockText(clock: clock)
          .minimumScaleFactor(0.7)
          .multilineTextAlignment(.trailing)
          .frame(maxWidth: 62, alignment: .trailing)
      } else {
        Text(content.title == nil ? appName : "Now playing").lineLimit(1).minimumScaleFactor(0.7)
        Spacer(minLength: 0)
      }
    }
    .font(.pixel(11))
    .foregroundStyle(color(colors.onHeader))
    .padding(.horizontal, 12)
    .frame(height: 32)
    .background { if !isFlat { Color(hex: colors.header) } }
  }

  @ViewBuilder private var words: some View {
    if let title = content.title {
      VStack(alignment: .leading, spacing: 6) {
        Text(title)
          .font(.pixel(16.5))
          .lineLimit(content.next == nil ? 4 : 2)
          .minimumScaleFactor(0.8)
          .privacySensitive()
        if let next = content.next {
          VStack(alignment: .leading, spacing: 2) {
            if let label = content.nextLabel {
              Text(label).font(.pixel(11)).foregroundStyle(color(colors.textMuted))
            }
            Text(next).font(.system(size: 13)).lineLimit(3).privacySensitive()
          }
        }
      }
      .accessibilityElement(children: .combine)
    } else {
      VStack(alignment: .leading, spacing: 10) {
        PixelMark(isPaused: true).fill(color(colors.accent)).frame(width: 28, height: 32)
        // Without a shared folder opening the app changes nothing here, so it is only a way in.
        Text(SharedFolder.url == nil ? "Open \(appName)" : "Open \(appName) to see your game here.")
          .font(.system(size: 13))
      }
    }
  }

  @ViewBuilder private var picture: some View {
    Group {
      if let cover = entry.cover {
        Image(uiImage: cover).resizable().scaledToFill()
      } else {
        PixelMark(isPaused: true).fill(color(colors.accent)).frame(width: 28, height: 32)
      }
    }
    .frame(width: 72, height: 96)
    .background { if !isFlat { Color(hex: colors.header) } }
    .clipped()
    .overlay { Rectangle().strokeBorder(color(colors.line), lineWidth: 1) }
    .privacySensitive()
    .accessibilityHidden(true)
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
      surface: "#f3eee1", header: "#e0d9c7", onHeader: "#26221c", line: "#26221c", text: "#26221c",
      textMuted: "#4f493d", accent: "#b23a24", playing: "#3f8a4f", onPlaying: "#141210", paused: "#e3a51c",
      onPaused: "#141210"),
    dark: GlanceColors(
      surface: "#202029", header: "#2c2c38", onHeader: "#e8e6f0", line: "#777790", text: "#e8e6f0",
      textMuted: "#adabbd", accent: "#91bded", playing: "#9ccf6a", onPlaying: "#141210", paused: "#f5dc4e",
      onPaused: "#141210"))

  /// The sample game, for the page where widgets are picked.
  static var example: GlanceContent {
    var content = empty
    content.title = "Lantern Hollow"
    content.nextLabel = "Next"
    content.next = "Ask the ferryman about the moon symbol"
    return content
  }
}
