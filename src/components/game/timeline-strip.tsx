/** The strip along the timeline that a finger slides on. */

import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  dayAt,
  marksOn,
  monthsOn,
  nameDay,
  strip,
  type Moment,
  type StripMark,
  type TimelineDay,
} from '@/domain/games/timeline';
import { describePlayTime } from '@/domain/sessions/session';
import { useToday } from '@/state/today';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from '@/components/ui/app-text';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { rectOf } from '@/components/ui/rect';
import { StatusTag, TagIcon } from '@/components/library/status-tag';
import { Glyph } from '@/components/journal/write-choice';

type Mark = Extract<Moment, { kind: 'milestone' }>['mark'];

/** The colors of a milestone, which are those of its play state. */
export function useMarkColors(mark: Mark): { fill: string; ink: string } {
  const { colors, status } = useTheme();
  if (typeof mark === 'object') {
    return mark.isEvent ? { fill: colors.surfaceRaised, ink: colors.onSurfaceRaised } : status.favorite;
  }
  if (mark === 'added' || mark === 'notStarted') return { fill: colors.header, ink: colors.onHeader };
  return status[mark];
}

export function MarkIcon({ mark, color, size }: { mark: Mark; color: string; size: 11 | 22 }) {
  if (typeof mark === 'object') return <PixelEmoji emoji={mark.emoji} color={color} size={size} />;
  if (mark === 'added') return <Glyph name="manage" color={color} size={size} />;
  return <TagIcon state={mark} color={color} size={size} />;
}

/** Room at both ends, so a finger reaches the first and the last day. */
const edge = 12;
const barWidth = 4;
const lowest = 4;
const highest = 36;
const markSize = 15;
const monthRoom = 56;

type Props = {
  /** Every day of the game, first to last. */
  days: TimelineDay[];
  /** The ones on the page. The others have a dim bar, and a finger passes them by. */
  shown: TimelineDay[];
  /** The day that is at the top of the page. */
  current: string | null;
  /** While a finger is on it. */
  isHeld: boolean;
  onHold: (isHeld: boolean) => void;
  onDay: (day: string) => void;
};

/**
 * The whole life of a game in one strip: a bar for each day, as high as the time played, and the
 * milestones above them. A finger that slides along it takes the page along.
 */
export function TimelineStrip({ days, shown, current, isHeld, onHold, onDay }: Props) {
  const today = useToday();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const box = useRef<ViewInstance>(null);
  /** Where the strip is on the screen, looked up once for each touch. */
  const left = useRef(0);
  const [width, setWidth] = useState(0);
  const [finger, setFinger] = useState<number | null>(null);
  const inner = Math.max(0, width - 2 * edge - 2 * borderWidth);
  const places = strip(days);
  const most = Math.max(1, ...days.map(({ minutes }) => minutes));
  // All bars are one single path. One drawing for each day would be hundreds of them for an old game.
  const pathOf = (list: TimelineDay[]) =>
    list
      .map(({ day, minutes }) => {
        const height = Math.max(lowest, Math.round((minutes / most) * highest));
        const x = Math.round(edge + (places.get(day) ?? 0) * inner - barWidth / 2);
        return `M${x} ${highest - height}h${barWidth}v${height}h-${barWidth}z`;
      })
      .join('');
  const isShown = new Set(shown.map(({ day }) => day));
  const now = days.find(({ day }) => day === current);
  const at = finger ?? (current ? (places.get(current) ?? 0) : 0);

  // Sliding goes to the nearest day that is shown, so the finger never has to hit a thin bar.
  const slide = ({ nativeEvent }: GestureResponderEvent) => {
    if (inner <= 0) return;
    const spot = Math.min(1, Math.max(0, (nativeEvent.pageX - left.current - borderWidth - edge) / inner));
    setFinger(spot);
    const day = dayAt(places, shown, spot);
    if (day && day !== current) onDay(day);
  };
  const letGo = () => {
    setFinger(null);
    onHold(false);
  };
  // One day on or back, for VoiceOver.
  const step = (by: number) => {
    const index = shown.findIndex(({ day }) => day === current);
    const next = shown[Math.min(shown.length - 1, Math.max(0, index + by))];
    if (next && next.day !== current) onDay(next.day);
  };

  return (
    <InsideWindow value={true}>
      <View style={styles.above}>
        <View
          ref={box}
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Days"
          accessibilityHint="Goes to another day"
          accessibilityValue={{ text: now ? describeDayShort(now, today) : '' }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          // The page may not take the finger back when it also goes up or down.
          onResponderTerminationRequest={() => false}
          onResponderGrant={(event) => {
            left.current = rectOf(box.current)?.x ?? 0;
            onHold(true);
            slide(event);
          }}
          onResponderMove={slide}
          onResponderRelease={letGo}
          onResponderTerminate={letGo}
          style={styles.strip}>
          {width > 0 && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width={width - 2 * borderWidth} height={highest} style={styles.bars}>
                <Path d={pathOf(days.filter(({ day }) => !isShown.has(day)))} fill={colors.panelLine} />
                <Path d={pathOf(shown)} fill={colors.accent} />
              </Svg>
              <View style={styles.ground} />
              {marksOn(days, places, (markSize + 1) / Math.max(1, inner)).map((mark) => (
                <View
                  key={mark.day}
                  style={[
                    styles.mark,
                    { left: Math.round(edge + mark.at * inner - markSize / 2) },
                    !isShown.has(mark.day) && styles.dim,
                  ]}>
                  <SmallMark {...mark} />
                </View>
              ))}
              {monthsOn(days, Math.max(1, Math.floor(inner / monthRoom))).map(({ label, at: start }) => (
                <AppText
                  key={`${label}${start}`}
                  variant="small"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1}
                  style={[
                    styles.month,
                    // A name near the end would stick out.
                    start * inner > inner - monthRoom * 0.7
                      ? { right: edge }
                      : { left: edge + start * inner },
                  ]}>
                  {label}
                </AppText>
              ))}
              {current && (
                <View style={[styles.now, { left: Math.round(edge + at * inner - nowWidth / 2) }]} />
              )}
            </View>
          )}
        </View>
        {isHeld && now && (
          <View
            pointerEvents="none"
            style={[
              styles.bubbleRow,
              { justifyContent: at < 0.34 ? 'flex-start' : at > 0.66 ? 'flex-end' : 'center' },
            ]}>
            <View style={styles.bubble}>
              <AppText variant="label" tone="onAccent" accessibilityRole="text" maxFontSizeMultiplier={1.2}>
                {describeDayShort(now, today)}
              </AppText>
            </View>
          </View>
        )}
      </View>
    </InsideWindow>
  );
}

const describeDayShort = ({ day, minutes }: TimelineDay, today: Date) =>
  [nameDay(day, today), minutes > 0 && describePlayTime(minutes)].filter(Boolean).join(' · ');

/** A small sign on the strip, such as the day the game was beaten. */
function SmallMark({ mark }: StripMark) {
  const styles = useStyles(makeStyles);
  const { fill, ink } = useMarkColors(mark);
  if (typeof mark === 'string' && mark !== 'added') return <StatusTag state={mark} size={markSize} />;
  return (
    <View style={[styles.emoji, { backgroundColor: fill }]}>
      <MarkIcon mark={mark} color={ink} size={11} />
    </View>
  );
}

const nowWidth = 14;
const barsTop = 20;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    // Its day covers the filters below.
    above: { zIndex: 1 },
    strip: {
      height: 84,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    bars: { position: 'absolute', left: 0, top: barsTop },
    ground: {
      position: 'absolute',
      left: edge,
      right: edge,
      top: barsTop + highest,
      height: borderWidth,
      backgroundColor: colors.panelLine,
    },
    mark: { position: 'absolute', top: 3 },
    dim: { opacity: 0.35 },
    emoji: {
      width: markSize,
      height: markSize,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.line,
    },
    month: { position: 'absolute', bottom: 0 },
    now: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: nowWidth,
      borderWidth,
      borderColor: colors.accent,
    },
    bubbleRow: { position: 'absolute', top: '100%', left: 0, right: 0, flexDirection: 'row' },
    bubble: {
      marginTop: space.sm,
      paddingHorizontal: space.md,
      paddingVertical: space.xs,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.accent,
    },
  });
