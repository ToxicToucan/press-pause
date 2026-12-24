import ActivityKit
import SwiftUI
import WidgetKit

/// The timer of the open session, in the Dynamic Island and on the Lock Screen.
struct SessionActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: SessionAttributes.self) { context in
      LockScreenView(state: context.state, isOld: context.isStale)
        .widgetURL(link(to: context.state.gameId))
    } dynamicIsland: { context in
      let state = context.state
      let colors = state.dark
      let color = Color(hex: state.clock.isRunning ? colors.playing : colors.paused)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          StateIcon(isRunning: state.clock.isRunning, colors: colors, size: 36)
            .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          ClockText(clock: state.clock)
            .font(.pixel(22))
            .minimumScaleFactor(0.5)
            .foregroundStyle(color)
            .multilineTextAlignment(.trailing)
            .frame(width: 104, height: 36, alignment: .trailing)
            .padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 2) {
            Text(state.title ?? appName).font(.pixel(16.5)).lineLimit(2)
            Text(describeState(state.clock, isOld: context.isStale))
              .font(.pixel(11)).foregroundStyle(.secondary)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, 4)
        }
      } compactLeading: {
        PixelMark(isPaused: !state.clock.isRunning).fill(color).frame(width: 14, height: 16)
          .accessibilityLabel(describeState(state.clock, isOld: context.isStale))
      } compactTrailing: {
        IslandClock(clock: state.clock, color: color)
      } minimal: {
        NarrowClock(clock: state.clock, color: color)
      }
      .keylineTint(color)
      .widgetURL(link(to: state.gameId))
    }
  }
}

/// iPhone Duo and a phone on its side give the Island a circle 28 points wide on each side.
private struct IslandClock: View {
  let clock: GlanceClock
  let color: Color

  var body: some View {
    if #available(iOS 27.0, *) {
      Fitted(clock: clock, color: color)
    } else {
      WideClock(clock: clock, color: color)
    }
  }

  @available(iOS 27.0, *)
  private struct Fitted: View {
    @Environment(\.isDynamicIslandLimitedInWidth) private var isNarrow
    let clock: GlanceClock
    let color: Color

    var body: some View {
      if isNarrow {
        NarrowClock(clock: clock, color: color)
      } else {
        WideClock(clock: clock, color: color)
      }
    }
  }
}

private struct WideClock: View {
  let clock: GlanceClock
  let color: Color

  var body: some View {
    ClockText(clock: clock)
      .font(.system(size: 14, weight: .semibold))
      .minimumScaleFactor(0.7)
      .foregroundStyle(color)
      .multilineTextAlignment(.trailing)
      // A counting text takes all the room it can get.
      .frame(width: clock.isLong ? 56 : 42, alignment: .trailing)
  }
}

private struct NarrowClock: View {
  let clock: GlanceClock
  let color: Color

  var body: some View {
    ClockText(clock: clock)
      .font(.system(size: 13, weight: .bold).width(.compressed))
      .minimumScaleFactor(0.5)
      .foregroundStyle(color)
      .multilineTextAlignment(.center)
      .frame(width: 28)
  }
}

extension GlanceClock {
  /// Has an hour in it, or gets there soon: nothing draws this again until the next save.
  fileprivate var isLong: Bool {
    isRunning ? Date.now.timeIntervalSince(countsFrom) > 1800 : length >= 3600
  }
}

private struct LockScreenView: View {
  @Environment(\.colorScheme) private var scheme
  let state: SessionAttributes.ContentState
  let isOld: Bool

  var body: some View {
    let colors = scheme == .dark ? state.dark : state.light
    let name = state.isNamedWhenLocked ? state.title : nil
    HStack(spacing: 12) {
      StateIcon(isRunning: state.clock.isRunning, colors: colors, size: 40)
      VStack(alignment: .leading, spacing: 3) {
        Text(name ?? appName).font(.pixel(16.5)).lineLimit(2)
        Text(describeState(state.clock, isOld: isOld)).font(.pixel(11)).foregroundStyle(Color(hex: colors.textMuted))
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      ClockText(clock: state.clock)
        .font(.pixel(27.5))
        .minimumScaleFactor(0.5)
        .multilineTextAlignment(.trailing)
        .frame(width: 124, alignment: .trailing)
    }
    .foregroundStyle(Color(hex: colors.text))
    .padding(14)
    .activityBackgroundTint(Color(hex: colors.surface))
    .activitySystemActionForegroundColor(Color(hex: colors.text))
  }
}
