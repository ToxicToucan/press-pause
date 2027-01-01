/** The timeline as one line from left to right, with a round sign for each date and the words across from it. */

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  breakBetween,
  mainMoments,
  nameDay,
  sayMoment,
  signOf,
  statesOn,
  type breaksIn,
  type Moment,
  type TimelineDay,
} from '@/domain/games/timeline';
import { signOfStory, type GameEvent } from '@/domain/journal/event';
import { describePlayTime } from '@/domain/sessions/session';
import { titleOf } from '@/domain/writing/markdown';
import { buzz } from '@/state/haptics';
import { useToday } from '@/state/today';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { openRead } from '@/components/journal/game-routes';
import { Glyph } from '@/components/journal/write-choice';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { useStory } from './story-timeline';
import { openMoment } from './timeline-day';
import { MarkIcon } from './timeline-strip';

const columnWidth = 188;
const gapWidth = 96;
const barHeight = 14;
const stem = 34;
/** The round sign, in squares of `dot`. */
const across = 19;
const dot = 4;
const signSize = across * dot;
/** Above and under the line, before large text makes it grow. */
const halfHeight = 238;
const mostGrowth = 1.6;

/** A circle of squares, like everything else here. `inset` makes it smaller. */
function roundPath(inset: number): string {
  const middle = across / 2;
  const radius = middle - inset;
  let path = '';
  for (let y = 0; y < across; y++) {
    const half = Math.sqrt(Math.max(0, radius ** 2 - (y + 0.5 - middle) ** 2));
    const from = Math.round(middle - half);
    if (half > 0 && from < across / 2) path += `M${from} ${y}h${across - 2 * from}v1H${from}z`;
  }
  return path;
}
const rim = roundPath(0);
const inside = roundPath(1.2);

/** One date on the line. */
type Stop = {
  id: string;
  sign: { small: string; big: string } | null;
  color: string;
  /** What is written on that color. */
  ink: string;
  /** "Nothing for 7 weeks", before it. */
  gap: string | null;
};

const lengthOf = ({ gap }: Stop) => columnWidth + (gap ? gapWidth : 0);

/** Moves the line from outside, such as from the strip. */
export type SidewaysHandle = { goTo: (id: string) => void };

type LineProps<T extends Stop> = {
  stops: T[];
  /** The one the page is at. Its sign is filled in. */
  current: string | null;
  onCurrent?: (id: string) => void;
  /** Without it, a sign is only there to read. */
  sayOpen?: string;
  onOpen?: (id: string) => void;
  /** What stands in the round sign when no date fits there. */
  icon?: (stop: T, color: string) => ReactNode;
  words: (stop: T) => ReactNode;
  handle?: Ref<SidewaysHandle>;
};

/** Only draws the columns near the ones in view, so years of days stay light. */
function Sideways<T extends Stop>(props: LineProps<T>) {
  const now = useToday();
  const { stops, current, onCurrent, sayOpen, onOpen, icon, words, handle } = props;
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const height = halfHeight * Math.min(Math.max(fontScale, 1), mostGrowth);
  const list = useRef<FlatList<T>>(null);
  const [width, setWidth] = useState(0);
  const { starts, total } = useMemo(() => {
    // The last one is where the line ends.
    const from = [0];
    for (const stop of stops) from.push(from.at(-1)! + lengthOf(stop));
    return { starts: from.slice(0, -1), total: from.at(-1)! };
  }, [stops]);
  const farthest = Math.max(0, total - width);

  const offsetOf = (id: string | null) => {
    const index = stops.findIndex((stop) => stop.id === id);
    if (index < 0) return 0;
    const middle = starts[index] + (stops[index].gap ? gapWidth : 0) + columnWidth / 2;
    return Math.min(farthest, Math.max(0, middle - width / 2));
  };
  const goTo = (id: string | null) => list.current?.scrollToOffset({ offset: offsetOf(id), animated: false });
  useImperativeHandle(handle, () => ({ goTo }));
  // Starts at the day the list was at, and stays there when the phone is turned or folded.
  const latest = useRef(goTo);
  useEffect(() => {
    latest.current = goTo;
  });
  const start = useRef(current);
  const byHand = useRef(false);
  useEffect(() => {
    start.current = current;
  }, [current]);
  useEffect(() => {
    if (width > 0) latest.current(start.current);
  }, [width]);

  return (
    <View testID="sideways" onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && (
        <FlatList
          ref={list}
          horizontal
          data={stops}
          keyExtractor={({ id }) => id}
          getItemLayout={(_, index) => ({
            length: lengthOf(stops[index]),
            offset: starts[index],
            index,
          })}
          initialNumToRender={5}
          windowSize={5}
          // Tapping the clock scrolls the page, not this.
          scrollsToTop={false}
          scrollEventThrottle={32}
          onScrollBeginDrag={() => {
            byHand.current = true;
          }}
          onScrollEndDrag={() => {
            byHand.current = false;
          }}
          onScroll={({ nativeEvent }) => {
            if (!onCurrent || farthest === 0) return;
            const { x } = nativeEvent.contentOffset;
            // The point that counts goes from the left side to the right one, so the ends have their turn.
            const point = x + width * Math.min(1, Math.max(0, x / farthest));
            const index = starts.findLastIndex((from) => from <= point);
            const id = stops[Math.max(0, index)]?.id;
            if (id === undefined || id === current) return;
            // Each day clicks by under the finger. Moved from the strip, that has said so already.
            if (byHand.current) buzz('pick');
            onCurrent(id);
          }}
          renderItem={({ item: stop, index }) => {
            const isUp = index % 2 === 0;
            const isCurrent = stop.id === current;
            const ink = isCurrent ? stop.ink : colors.text;
            const sign = (
              <>
                <Svg
                  width={signSize}
                  height={signSize}
                  viewBox={`0 0 ${across} ${across}`}
                  style={StyleSheet.absoluteFill}>
                  <Path d={rim} fill={stop.color} />
                  {!isCurrent && <Path d={inside} fill={colors.surface} />}
                </Svg>
                {stop.sign ? (
                  <>
                    {stop.sign.small !== '' && (
                      <AppText
                        variant="small"
                        numberOfLines={stop.sign.big ? 1 : 3}
                        maxFontSizeMultiplier={1.1}
                        style={[styles.small, { color: ink }]}>
                        {stop.sign.small}
                      </AppText>
                    )}
                    {stop.sign.big !== '' && (
                      <AppText variant="label" maxFontSizeMultiplier={1.1} style={{ color: ink }}>
                        {stop.sign.big}
                      </AppText>
                    )}
                  </>
                ) : (
                  // In a view of its own, or the circle covers it on the web.
                  <View>{icon?.(stop, ink)}</View>
                )}
              </>
            );
            return (
              <View style={styles.column}>
                {stop.gap && (
                  <View style={styles.gap}>
                    <View style={[styles.gapWords, { bottom: height + barHeight + space.sm }]}>
                      <AppText variant="small" style={styles.middle}>
                        {stop.gap}
                      </AppText>
                    </View>
                    <View style={[styles.dots, { top: height }]}>
                      {Array.from({ length: 6 }, (_, each) => (
                        <View key={each} style={styles.dot} />
                      ))}
                    </View>
                  </View>
                )}
                <View style={{ width: columnWidth, height: height * 2 + barHeight }}>
                  <View style={[styles.bar, { top: height, backgroundColor: stop.color }]} />
                  <View
                    style={[
                      styles.stem,
                      { backgroundColor: stop.color, top: isUp ? height - stem : height + barHeight },
                    ]}
                  />
                  {/* Points from the line to the words. */}
                  {[10, 5].map((half, step) => (
                    <View
                      key={half}
                      style={[
                        styles.point,
                        {
                          backgroundColor: stop.color,
                          width: half * 2,
                          marginLeft: -half,
                          top: isUp ? height + barHeight + step * dot : height - (step + 1) * dot,
                        },
                      ]}
                    />
                  ))}
                  {onOpen ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={sayOpen && `${nameDay(stop.id, now)}. ${sayOpen}`}
                      onPress={() => onOpen(stop.id)}
                      style={({ pressed }) => [
                        styles.sign,
                        { top: isUp ? height - stem - signSize : height + barHeight + stem },
                        pressed && styles.pressed,
                      ]}>
                      {sign}
                    </Pressable>
                  ) : (
                    // The words say the date too.
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={[
                        styles.sign,
                        { top: isUp ? height - stem - signSize : height + barHeight + stem },
                      ]}>
                      {sign}
                    </View>
                  )}
                  <View
                    pointerEvents="box-none"
                    style={[
                      styles.words,
                      isUp
                        ? { top: height + barHeight + dot * 2, bottom: 0 }
                        : { top: 0, bottom: height + barHeight + dot * 2, justifyContent: 'flex-end' },
                    ]}>
                    <InsideWindow value={true}>
                      <View style={[styles.card, { borderColor: colors.panelLine }]}>{words(stop)}</View>
                    </InsideWindow>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

/** How many things of one day fit beside the line. */
const mostMoments = 3;

type DaysProps = {
  gameId: string;
  /** Every day, which says how the game stood. */
  days: TimelineDay[];
  /** The ones to draw, first to last. */
  shown: TimelineDay[];
  breaks: ReturnType<typeof breaksIn>;
  current: string | null;
  onCurrent: (day: string) => void;
  /** Shows everything of a day, in the list. */
  onOpen: (day: string) => void;
  handle: Ref<SidewaysHandle>;
};

/** What the player did, from left to right. The line has the color of how the game stood. */
export function SidewaysDays({ gameId, days, shown, breaks, current, onCurrent, onOpen, handle }: DaysProps) {
  const now = useToday();
  const styles = useStyles(makeStyles);
  const { colors, status } = useTheme();
  // Every day becomes a stop on the line, with the color of the play state the game had then.
  const stops = useMemo(() => {
    const states = statesOn(days);
    return shown.map(({ day, minutes, moments }, index) => {
      const state = states.get(day);
      const { fill, ink } =
        state && state !== 'notStarted' ? status[state] : { fill: colors.panelLine, ink: colors.text };
      return {
        id: day,
        sign: signOf(day),
        color: fill,
        ink,
        gap: index === 0 ? null : breakBetween(breaks, shown[index - 1].day, day),
        minutes,
        // With one more than fits, that one is as short as saying so.
        ...(moments.length === mostMoments + 1
          ? { shown: moments, more: 0 }
          : mainMoments(moments, mostMoments)),
      };
    });
  }, [days, shown, breaks, status, colors]);
  return (
    <Sideways
      stops={stops}
      current={current}
      onCurrent={onCurrent}
      sayOpen="Shows the whole day in the list"
      onOpen={onOpen}
      handle={handle}
      words={({ id, minutes, shown: main, more }) => (
        <>
          <AppText variant="small" numberOfLines={1}>
            {[nameDay(id, now), minutes > 0 && describePlayTime(minutes)].filter(Boolean).join(', ')}
          </AppText>
          {main.map((moment) => (
            <MomentLine key={moment.id} gameId={gameId} moment={moment} />
          ))}
          {more > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${more} more on ${nameDay(id, now)}`}
              onPress={() => onOpen(id)}
              style={({ pressed }) => [styles.moment, pressed && styles.pressed]}>
              <AppText variant="control" tone="link">
                {more} more
              </AppText>
            </Pressable>
          )}
        </>
      )}
    />
  );
}

/** One thing that happened, in two lines at most. */
function MomentLine({ gameId, moment }: { gameId: string; moment: Moment }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const isPhotos = moment.kind === 'photos';
  const link = isPhotos ? ({ kind: 'photo', id: moment.photos[0].id } as const) : moment.link;
  const said = isPhotos
    ? moment.photos.length === 1
      ? (moment.photos[0].description ?? '1 photo')
      : `${moment.photos.length} photos`
    : moment.kind === 'session'
      ? moment.did || moment.next
      : moment.title;
  return (
    <Pressable
      accessibilityRole={link ? 'button' : 'text'}
      accessibilityLabel={isPhotos ? (said ?? undefined) : sayMoment(moment)}
      disabled={!link}
      onPress={link ? () => openMoment(gameId, link) : undefined}
      style={({ pressed }) => [styles.moment, pressed && styles.pressed]}>
      {moment.kind === 'milestone' ? (
        <MarkIcon mark={moment.mark} color={colors.text} size={22} />
      ) : (
        <Glyph
          name={isPhotos ? 'journal' : moment.kind === 'session' ? 'done' : moment.icon}
          color={moment.kind === 'session' ? colors.done : colors.textMuted}
        />
      )}
      <AppText
        variant={moment.kind === 'milestone' ? 'label' : undefined}
        accessibilityRole="text"
        numberOfLines={2}
        style={styles.said}>
        {said}
      </AppText>
    </Pressable>
  );
}

/** The colors of play states, only to tell one event from the next. The story has no states of its own. */
const turns = ['favorite', 'onHold', 'dropped', 'beaten', 'upNext', 'playing'] as const;

/** The story of the game, from left to right. Holding an event opens its menu. */
export function SidewaysStory({ gameId, story }: { gameId: string; story: GameEvent[] }) {
  const styles = useStyles(makeStyles);
  const { colors, status } = useTheme();
  const { itemsOf, openMenu, menu } = useStory({ gameId, story, moves: ['Move earlier', 'Move later'] });
  // Events have no play state, so they take turns with the same colors, only to tell them apart.
  const stops = useMemo(
    () =>
      story.map((event, index) => {
        const { fill, ink } = status[turns[index % turns.length]];
        const { id, storyDate } = event;
        return { id, sign: signOfStory(storyDate), color: fill, ink, gap: null, event };
      }),
    [story, status],
  );
  return (
    <>
      <Sideways
        stops={stops}
        current={null}
        icon={({ event }, color) => <PixelEmoji emoji={event.icon} color={color} size={32} />}
        words={({ event, sign, color }) => {
          const { id, title, notes, icon, storyDate } = event;
          const about = notes && titleOf(notes);
          const actions = itemsOf(event);
          return (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel={[storyDate, title, about].filter(Boolean).join('. ')}
              accessibilityActions={actions.map(({ label }) => ({ name: label, label }))}
              onAccessibilityAction={({ nativeEvent }) =>
                actions.find(({ label }) => label === nativeEvent.actionName)?.onPress()
              }
              onPress={() => openRead({ id: gameId, event: id })}
              onLongPress={() => {
                buzz('hold');
                openMenu(event);
              }}
              style={({ pressed }) => [styles.event, pressed && styles.pressed]}>
              {sign && <PixelEmoji emoji={icon} color={colors.text} size={22} />}
              <AppText variant="label" accessibilityRole="text" numberOfLines={3}>
                {title}
              </AppText>
              <View style={[styles.rule, { backgroundColor: color }]} />
              {/* The round sign has no room for a long date. */}
              {!sign && storyDate && (
                <AppText variant="small" numberOfLines={2}>
                  {storyDate}
                </AppText>
              )}
              {about && (
                <AppText variant="small" numberOfLines={!sign && storyDate ? 2 : 3}>
                  {about}
                </AppText>
              )}
            </Pressable>
          );
        }}
      />
      {menu}
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    column: { flexDirection: 'row' },
    bar: { position: 'absolute', left: 0, right: 0, height: barHeight },
    stem: { position: 'absolute', left: columnWidth / 2 - dot / 2, width: dot, height: stem },
    point: { position: 'absolute', left: columnWidth / 2, height: dot },
    sign: {
      position: 'absolute',
      left: (columnWidth - signSize) / 2,
      width: signSize,
      height: signSize,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: dot * 2,
    },
    small: { textAlign: 'center' },
    words: { position: 'absolute', left: 6, right: 6 },
    card: { flexShrink: 1, overflow: 'hidden', borderWidth, backgroundColor: colors.surface, padding: 8 },
    moment: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
    said: { flex: 1 },
    event: { gap: 6, minHeight: 44 },
    rule: { width: 44, height: dot },
    gap: { width: gapWidth },
    gapWords: { position: 'absolute', left: 4, right: 4 },
    middle: { textAlign: 'center' },
    dots: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: barHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-evenly',
    },
    dot: { width: 6, height: 6, backgroundColor: colors.panelLine },
    pressed: { opacity: 0.6 },
  });
