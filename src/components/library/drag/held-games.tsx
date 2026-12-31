/** What is seen while dragging: the games under the finger, and those on their way back. */

import { useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Animated, Dimensions, StyleSheet, View, type ViewInstance } from 'react-native';

import { roomOf, type BoxSize } from '@/domain/shelves/bookcase';
import { playStates, type Game } from '@/domain/games/game';
import type { Pose } from '@/domain/shelves/shelf';
import { isMotionReduced } from '@/state/haptics';
import { heavyBorder, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { HeldBox } from '@/components/bookcase/moving-box';
import { Cover } from '@/components/pictures/cover';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { Ghost, GhostLine, useLeaving } from '@/components/touch/drag-picture';
import { rectOf, type Rect } from '@/components/ui/rect';
import { type Point, type Held, middleOf, GameDragger } from './game-dragger';

/** What follows the finger. */
export function Ghosts({ dragger, page }: { dragger: GameDragger; page: ViewInstance | null }) {
  const held = useSyncExternalStore(dragger.subscribe, () => {
    const now = dragger.get();
    return now.isLanding ? null : now.held;
  });
  const box = useSyncExternalStore(dragger.subscribe, () => dragger.get().held);
  const shown = useLeaving(held?.box ? null : held);
  if (box?.box) return <BoxesInHand key={box.game.id} dragger={dragger} held={box} page={page} />;
  if (!shown?.rect) return null;
  const { game, from, rect } = shown;
  return (
    <Ghost
      key={`${from}/${game.id}`}
      testID="held-game"
      rect={rect}
      page={page}
      offset={dragger.offset}
      isLeaving={held === null}
      // A line of the list is wide and low, a cover is upright.
      grows={isLine(rect) ? 1.03 : 1.12}>
      <HeldGame game={game} rect={rect} />
    </Ghost>
  );
}

const noFinger = new Animated.ValueXY();

/** Boxes on their way back to another shelf, after Undo. */
export function Travelers({ dragger, page }: { dragger: GameDragger; page: ViewInstance | null }) {
  const trips = useSyncExternalStore(dragger.subscribe, () => dragger.get().trips);
  if (trips.length === 0) return null;
  const corner = rectOf(page) ?? { x: 0, y: 0 };
  const onPage = ({ x, y }: Point) => ({ x: x - corner.x, y: y - corner.y });
  return trips.map(({ id, shelf, box, at, to }, index) => (
    <HeldBox
      key={id}
      testID="going-back"
      looks={box.looks}
      size={box.size}
      pose={box.pose}
      turnsTo={dragger.poseOn(shelf, id) ?? box.pose}
      start={onPage(middleOf(at))}
      lead={onPage(middleOf(at))}
      trail={index}
      weight={0}
      pops={false}
      offset={noFinger}
      home={onPage(to)}
      falls={null}
      isSmall={false}
      isLeaving={false}
      onHome={() => dragger.comeHome(id)}
    />
  ));
}

/** The box in the hand, with the other selected ones behind it. */
function BoxesInHand({
  dragger,
  held,
  page,
}: {
  dragger: GameDragger;
  held: Held;
  page: ViewInstance | null;
}) {
  const flight = useSyncExternalStore(dragger.subscribe, () => dragger.get().flight);
  const falls = useSyncExternalStore(dragger.subscribe, () => dragger.get().falls);
  const isLanding = useSyncExternalStore(dragger.subscribe, () => dragger.get().isLanding);
  const isNearBin = useSyncExternalStore(dragger.bin.subscribe, () => dragger.bin.get().isNear);
  const isNear = useSyncExternalStore(dragger.subscribe, () => dragger.get().isNearSpots) || isNearBin;
  // The page itself stays where it is while something on it is dragged.
  const [corner] = useState(() => rectOf(page) ?? { x: 0, y: 0, ...Dimensions.get('window') });
  const onPage = ({ x, y }: Point) => ({ x: x - corner.x, y: y - corner.y });
  if (!held.rect) return null;
  const middleOf = ({ x, y, width, height }: Rect) => onPage({ x: x + width / 2, y: y + height / 2 });
  const lead = middleOf(held.rect);
  const count = held.all.length;
  // The held one is drawn last, so it is on top. It also leaves the hand first.
  return [held, ...held.mates]
    .map(({ game, rect, box }, trail) => {
      if (!box) return null;
      const to = flight?.to[game.id];
      return (
        <HeldBox
          key={game.id}
          testID={trail === 0 ? 'held-game' : 'held-mate'}
          looks={isMotionReduced() ? { ...box.looks, isLit: true } : box.looks}
          size={box.size}
          pose={box.pose}
          start={rect ? middleOf(rect) : lead}
          lead={lead}
          trail={trail}
          weight={count - 1}
          pops={held.pops}
          offset={dragger.offset}
          passing={dragger.passing}
          home={to ? onPage(to) : null}
          falls={falls && onPage(falls)}
          isSmall={isNear}
          isLeaving={isLanding && !to && !falls}
          onHome={() => dragger.arrive(game.id)}>
          {trail === 0 && count > 1 && !isLanding && <Count of={count} size={box.size} pose={box.pose} />}
          {trail === 0 && !isLanding && (
            <WhereTo dragger={dragger} size={box.size} pose={box.pose} from={lead.x} wide={corner.width} />
          )}
        </HeldBox>
      );
    })
    .reverse();
}

/** How many are in the hand, on the corner of the first. */
function Count({ of, size, pose }: { of: number; size: BoxSize; pose: Pose }) {
  const styles = useStyles(makeStyles);
  const { wide, tall } = roomOf(size, pose);
  return (
    <View style={[styles.count, { left: wide / 2 - 14, top: -tall / 2 - 18 }]}>
      <AppText variant="control" tone="onAccent" maxFontSizeMultiplier={1.2}>
        {of}
      </AppText>
    </View>
  );
}

/** What letting go would do, over the box. */
function WhereTo({
  dragger,
  size,
  pose,
  from,
  wide,
}: {
  dragger: GameDragger;
  size: BoxSize;
  pose: Pose;
  from: number;
  wide: number;
}) {
  const styles = useStyles(makeStyles);
  const goesTo = useSyncExternalStore(dragger.subscribe, () => {
    const { held, over } = dragger.get();
    return over && held && over.shelf !== held.from ? over.shelf : null;
  });
  const named = useSyncExternalStore(dragger.subscribe, () => dragger.get().named);
  const spot = useSyncExternalStore(dragger.subscribe, () => dragger.get().spot);
  if (named)
    return (
      // Under the box, because the names are at the top.
      <View style={[styles.above, { top: roomOf(size, pose).tall / 2 + 12 }]}>
        <Flag offset={dragger.offset} from={from} wide={wide}>
          <AppText variant="small" tone="onSelected" maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {named.isIn ? `Already in ${named.label}` : `Add to ${named.label}`}
          </AppText>
        </Flag>
      </View>
    );
  // On the spots under the names these say it themselves, right where one looks.
  if (!goesTo || goesTo === 'all' || spot) return null;
  const name = goesTo === 'stand' ? 'Play' : goesTo === 'upNext' ? 'Up next' : playStates[goesTo];
  return (
    <View style={[styles.above, { bottom: roomOf(size, pose).tall / 2 + 20 }]}>
      <Flag offset={dragger.offset} from={from} wide={wide}>
        <AppText variant="small" tone="onSelected" maxFontSizeMultiplier={1.2} numberOfLines={1}>
          {name}
        </AppText>
      </Flag>
    </View>
  );
}
/** The sign at a box that is carried. At the side of the screen it stays whole and lets the box go on. `from` is where the middle of the box was, on a page so `wide`. */
function Flag({
  offset,
  from,
  wide,
  children,
}: PropsWithChildren<{ offset: Animated.ValueXY; from: number; wide: number }>) {
  const styles = useStyles(makeStyles);
  const [half, setHalf] = useState(0);
  const need = Math.min(half + 6, wide / 2 - 1);
  const aside = offset.x.interpolate({
    inputRange: [-from, need - from, wide - need - from, wide - from],
    outputRange: [need, 0, 0, -need],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      onLayout={({ nativeEvent }) => setHalf(nativeEvent.layout.width / 2)}
      style={[styles.flag, half > 0 && { transform: [{ translateX: aside }] }]}>
      {children}
    </Animated.View>
  );
}
const isLine = ({ width, height }: Rect) => width > height * 1.5;

/** One of the games in the hand, as a line or as a cover, whichever it was where it was picked up. */
function HeldGame({ game, rect }: { game: Game; rect: Rect }) {
  const styles = useStyles(makeStyles);
  const { status } = useTheme();
  return isLine(rect) ? (
    <GhostLine label={game.title} height={rect.height} bold />
  ) : (
    <View style={[styles.cover, { height: (rect.width * coverHeight) / coverWidth }]}>
      <Cover
        game={game}
        outline={game.playState === 'notStarted' ? undefined : status[game.playState].fill}
      />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    above: { position: 'absolute', left: -140, width: 280, alignItems: 'center' },
    flag: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      backgroundColor: colors.selected,
    },
    count: {
      position: 'absolute',
      minWidth: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      borderWidth: heavyBorder,
      borderColor: colors.line,
      backgroundColor: colors.accent,
    },
    cover: { boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  });
