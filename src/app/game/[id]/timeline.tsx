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
import { SidewaysDays, SidewaysStory, type SidewaysHandle } from '@/components/game/timeline-sideways';
import { TimelineStrip } from '@/components/game/timeline-strip';
import { Menu } from '@/components/ui/menu';
import { useUndo } from '@/components/ui/undo';
import { backTo, writeEvent } from '@/components/journal/game-routes';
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
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useTimelineLook } from '@/state/preferences';
import { useEvents, useGame, useTimeline } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

/** The ways to look at a timeline. The story has one order, so its list is only a list. */
type Way = 'list' | 'newest' | 'oldest' | 'sideways';

/** Days drawn at once, and how many come after that each time. Hundreds in one go would stop the phone. */
const atFirst = 12;
const step = 12;
const pauseMs = 40;
/** How far under the strip a day has to be before the one above it counts. */
const under = 40;
/** The page is still moving to where the strip sent it. */
const settleMs = 200;
const justMoved = (at: number) => Date.now() - at < settleMs;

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
  const saved = useTimelineLook();
  // Turns at once, without waiting for the save.
  const [turned, setTurned] = useState<Partial<{ isNewest: boolean; isSideways: boolean }>>({});
  const [isChoosing, setIsChoosing] = useState(false);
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
  const sideways = useRef<SidewaysHandle>(null);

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

  const isNewest = turned.isNewest ?? saved?.isNewest ?? true;
  const isSideways = turned.isSideways ?? saved?.isSideways ?? false;
  const shown = days ? filterTimeline(days, filter) : [];
  const ordered = isNewest ? [...shown].reverse() : shown;
  const total = ordered.length;
  useEffect(() => {
    if (count >= total || isSideways) return;
    const timer = setTimeout(() => setCount(count + step), pauseMs);
    return () => clearTimeout(timer);
  }, [count, total, isSideways]);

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
    if (next.isNewest !== undefined) setTurned((now) => ({ ...now, isNewest: next.isNewest }));
  };
  const keep = (key: 'timelineOrder' | 'timelineView', value: string) => {
    const save = () => settings.set(key, value);
    save().catch(() => offer("That didn't save", save, 'Try again'));
  };
  /** The list, at this day when there is one, or else where the page is. */
  const showList = (day: string | null) => {
    places.current.clear();
    const index = ordered.findIndex((one) => one.day === day);
    wanted.current = index > 0 ? day : null;
    setCurrent(day);
    setCount(Math.max(atFirst, index + step));
    setTurned((now) => ({ ...now, isSideways: false }));
    keep('timelineView', 'list');
  };
  const way = isSideways ? 'sideways' : isStory ? 'list' : isNewest ? 'newest' : 'oldest';
  const ways: Partial<Record<Way, string>> = isStory
    ? { list: 'List', sideways: 'Sideways' }
    : { newest: 'List, newest first', oldest: 'List, oldest first', sideways: 'Sideways' };
  const look = (next: Way) => {
    setIsChoosing(false);
    if (next === way) return;
    if (next === 'sideways') {
      wanted.current = null;
      setCurrent(at);
      scroller.current?.scrollTo({ y: 0, animated: false });
      setTurned((now) => ({ ...now, isSideways: true }));
      keep('timelineView', 'sideways');
      return;
    }
    if (isSideways) showList(isStory ? null : at);
    if (next !== 'list' && (next === 'newest') !== isNewest) {
      change({ isNewest: next === 'newest' });
      keep('timelineOrder', next);
    }
  };
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isSideways || isHeld || wanted.current || justMoved(movedAt.current)) return;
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
            if (isSideways) {
              movedAt.current = Date.now();
              sideways.current?.goTo(day);
              return;
            }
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
        wide={isSideways}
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
              <Button
                label="View"
                accessibilityHint="Picks a list or a line that runs sideways"
                kind="quiet"
                small
                onPress={() => setIsChoosing(true)}
              />
            </View>
          </>
        }
        tabs={isStory ? undefined : bar}>
        {isStory ? (
          story.length > 0 ? (
            isSideways ? (
              <SidewaysStory gameId={id} story={story} />
            ) : (
              <StoryTimeline gameId={id} story={story} />
            )
          ) : (
            <AppText>
              Nothing here yet. Tap + Event and write what happened in the game, such as “Year 988, the great
              flood”.
            </AppText>
          )
        ) : isSideways && total > 0 ? (
          <SidewaysDays
            key={filter}
            gameId={id}
            days={days}
            shown={shown}
            breaks={breaks}
            current={at}
            onCurrent={(day) => {
              if (!isHeld && !justMoved(movedAt.current)) setCurrent(day);
            }}
            onOpen={showList}
            handle={sideways}
          />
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
      {isChoosing && (
        <Menu title="View" onClose={() => setIsChoosing(false)}>
          <Chips accessibilityRole="radiogroup">
            {(Object.keys(ways) as Way[]).map((each) => (
              <Chip
                key={each}
                role="radio"
                label={ways[each]!}
                selected={each === way}
                onPress={() => look(each)}
              />
            ))}
          </Chips>
        </Menu>
      )}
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
