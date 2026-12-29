/** The timeline of a game. */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Chip, Chips, SideChips } from '@/components/ui/chip';
import { MissingGame } from '@/components/ui/missing-game';
import { Screen } from '@/components/page/screen';
import { Day } from '@/components/game/timeline-day';
import { StoryTimeline } from '@/components/game/story-timeline';
import { TimelineStrip } from '@/components/game/timeline-strip';
import { useUndo } from '@/components/ui/undo';
import { backTo, writeEvent } from '@/components/journal/world-links';
import {
  breakBetween,
  breaksIn,
  dayAt,
  filterTimeline,
  strip,
  timelineFilters,
  type TimelineFilter,
} from '@/domain/games/timeline';
import { storyOf } from '@/domain/journal/event';
import { buzz } from '@/state/feel';
import { useJournal } from '@/state/journal-context';
import { useNewestFirst } from '@/state/preferences';
import { useEvents, useGame, useTimeline } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

/** Days drawn at once, and how many come after that each time. Hundreds in one go would stop the phone. */
const atFirst = 12;
const step = 12;
const pauseMs = 40;
/** How far under the strip a day has to be before the one above it counts. */
const under = 40;
/** The page is still moving to where the strip sent it. */
const settleMs = 200;

const icons = { all: 'journal', session: 'forward', note: 'notes', milestone: 'achievement' } as const;
const nothing: Record<TimelineFilter, string> = {
  all: 'Nothing here yet.',
  session: 'No sessions yet.',
  note: 'No notes yet.',
  milestone: 'No milestones yet.',
};

/**
 * The whole life of a game in the journal: its sessions, notes and milestones, day by day. Beside it is
 * the story of the game itself, which only has what the player wrote.
 */
export default function TimelineScreen() {
  const { id, view } = useLocalSearchParams<{ id: string; view?: 'story' }>();
  const isStory = view === 'story';
  const styles = useStyles(makeStyles);
  const { settings } = useJournal();
  const offer = useUndo();
  const insets = useScreenInsets();
  const game = useGame(id);
  const days = useTimeline(id);
  const events = useEvents(id);
  const saved = useNewestFirst();
  // Turns at once, without waiting for the save.
  const [turned, setTurned] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [current, setCurrent] = useState<string | null>(null);
  const [isHeld, setIsHeld] = useState(false);
  const [count, setCount] = useState(atFirst);
  const scroller = useRef<ScrollViewInstance>(null);
  /** Where each day starts in the list, where the list starts on the page, and how high the strip is. */
  const places = useRef(new Map<string, number>());
  const listTop = useRef(0);
  const barHeight = useRef(0);
  /** A day to go to as soon as it is drawn. */
  const wanted = useRef<string | null>(null);
  const movedAt = useRef(0);

  const covered = insets.top;
  const goTo = useCallback(
    (day: string) => {
      const y = places.current.get(day);
      if (y === undefined) {
        wanted.current = day;
        return;
      }
      wanted.current = null;
      movedAt.current = Date.now();
      scroller.current?.scrollTo({
        y: Math.max(0, listTop.current + y - covered - barHeight.current),
        animated: false,
      });
    },
    [covered],
  );
  const onPlace = useCallback(
    (day: string, y: number) => {
      places.current.set(day, y);
      if (wanted.current === day) goTo(day);
    },
    [goTo],
  );

  const isNewest = turned ?? saved ?? true;
  const shown = days ? filterTimeline(days, filter) : [];
  const ordered = isNewest ? [...shown].reverse() : shown;
  const total = ordered.length;
  useEffect(() => {
    if (count >= total) return;
    const timer = setTimeout(() => setCount(count + step), pauseMs);
    return () => clearTimeout(timer);
  }, [count, total]);

  if (game === null || days === null) return <MissingGame />;
  if (!game || !days || !events || saved === undefined) return <Screen />;

  // A filter or a deleted note can take away the day the page was at.
  const at = ordered.some(({ day }) => day === current) ? current : (ordered[0]?.day ?? null);
  const breaks = breaksIn(days);
  /** Another list in place of this one, at the same day. */
  const change = (next: { filter?: TimelineFilter; isNewest?: boolean }) => {
    const list = filterTimeline(days, next.filter ?? filter);
    const spot = at ? strip(days).get(at) : undefined;
    const day = spot === undefined ? null : dayAt(strip(days), list, spot);
    places.current.clear();
    const isAtTop = at === ordered[0]?.day;
    // Someone who hasn't gone anywhere yet stays at the top.
    wanted.current = isAtTop ? null : day;
    setCurrent(isAtTop ? null : day);
    const index = list.findIndex((one) => one.day === day);
    const isTurned = next.isNewest ?? isNewest;
    setCount(isAtTop ? atFirst : Math.max(atFirst, (isTurned ? list.length - index : index) + step));
    if (next.filter) setFilter(next.filter);
    if (next.isNewest !== undefined) setTurned(next.isNewest);
  };
  const flip = () => {
    change({ isNewest: !isNewest });
    const save = () => settings.set('timelineOrder', isNewest ? 'oldest' : 'newest');
    save().catch(() => offer("That didn't save", save, 'Try again'));
  };
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isHeld || wanted.current || Date.now() - movedAt.current < settleMs) return;
    // Another list just took the place of this one.
    if (ordered.length > 0 && !places.current.has(ordered[0].day)) return;
    const { contentOffset, layoutMeasurement, contentSize } = nativeEvent;
    // The last days are too short to ever reach the strip.
    const isEnd = contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 2;
    const line = contentOffset.y + covered + barHeight.current + under - listTop.current;
    let next = ordered[0]?.day ?? null;
    for (const { day } of ordered) {
      const y = places.current.get(day);
      if (y === undefined || (y > line && !isEnd)) break;
      next = day;
    }
    if (next !== at) setCurrent(next);
  };

  const story = storyOf(events);
  /** The other timeline, from its top. */
  const show = (next: 'story' | undefined) => {
    wanted.current = null;
    places.current.clear();
    setCurrent(null);
    setCount(atFirst);
    scroller.current?.scrollTo({ y: 0, animated: false });
    router.setParams({ view: next });
  };

  const bar = () => (
    <View
      style={styles.bar}
      onLayout={({ nativeEvent }) => {
        barHeight.current = nativeEvent.layout.height;
      }}>
      {days.length > 1 && (
        <TimelineStrip
          days={days}
          shown={shown}
          current={at}
          isHeld={isHeld}
          onHold={setIsHeld}
          onDay={(day) => {
            buzz('pick');
            setCurrent(day);
            const index = ordered.findIndex((one) => one.day === day);
            if (index >= count) setCount(index + step);
            goTo(day);
          }}
        />
      )}
      <SideChips accessibilityRole="radiogroup">
        {(Object.keys(timelineFilters) as TimelineFilter[]).map((each) => (
          <Chip
            key={each}
            role="radio"
            label={timelineFilters[each]}
            icon={icons[each]}
            selected={each === filter}
            onPress={() => each !== filter && change({ filter: each })}
          />
        ))}
      </SideChips>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !isHeld }} />
      <Screen
        scroller={scroller}
        locked={isHeld}
        onScroll={onScroll}
        top={
          <>
            <BackLink
              onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))}
            />
            <View style={styles.top}>
              <View style={styles.title}>
                <AppText variant="screenTitle">Timeline</AppText>
                <AppText variant="small">{game.title}</AppText>
              </View>
              <Button
                label="+ Event"
                kind="quiet"
                small
                onPress={() => writeEvent(id, isStory ? { story: 'yes' } : {})}
              />
            </View>
            <View style={styles.views}>
              <Chips accessibilityRole="radiogroup">
                <Chip
                  role="radio"
                  label="What you did"
                  selected={!isStory}
                  onPress={() => isStory && show(undefined)}
                />
                <Chip
                  role="radio"
                  label="The story"
                  selected={isStory}
                  onPress={() => !isStory && show('story')}
                />
              </Chips>
              {!isStory && (
                <Button
                  label={isNewest ? 'New first' : 'Old first'}
                  accessibilityHint="Turns the order around"
                  kind="quiet"
                  small
                  onPress={flip}
                />
              )}
            </View>
          </>
        }
        tabs={isStory ? undefined : bar}>
        {isStory ? (
          story.length > 0 ? (
            <StoryTimeline gameId={id} story={story} />
          ) : (
            <AppText>
              Nothing here yet. Tap + Event and write what happened in the game, such as “Year 988, the great
              flood”.
            </AppText>
          )
        ) : (
          <View
            key={`${filter}/${isNewest}`}
            onLayout={({ nativeEvent }) => {
              listTop.current = nativeEvent.layout.y;
            }}>
            {total === 0 && <AppText>{nothing[filter]}</AppText>}
            {ordered.slice(0, count).map((day, index) => (
              <Day
                key={day.day}
                gameId={id}
                day={day}
                gap={index === 0 ? null : breakBetween(breaks, ordered[index - 1].day, day.day)}
                isCurrent={day.day === at}
                isFirst={index === 0}
                onPlace={onPlace}
              />
            ))}
          </View>
        )}
      </Screen>
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.md },
    views: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
    },
    title: { flexGrow: 1, flexShrink: 1 },
    bar: {
      gap: 10,
      paddingTop: space.sm,
      paddingBottom: space.sm,
      borderBottomWidth: borderWidth,
      borderColor: colors.line,
    },
  });
