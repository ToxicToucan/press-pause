/**
 * A box that moves: one that turns on its shelf and one that is held. The movement runs beside the
 * rest of the app, in functions marked `'worklet'`, so it stays smooth while a page is busy. Such a
 * function needs a place of its own in the file, or iOS closes the app.
 */

import { useEffect, type PropsWithChildren } from 'react';
import { View, type Animated as RNAnimated, type ViewStyle } from 'react-native';
import Moving, {
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  boxMatrix,
  isSeen,
  sideMatrix,
  sides,
  stances,
  type BoxSize,
  type Side,
  type Stance,
} from '@/domain/shelves/bookcase';
import type { Pose } from '@/domain/shelves/shelf';
import { isMotionReduced } from '@/state/haptics';

import { isWeb, SideArt, sideStyle, type BoxLooks } from './box';

/** Steps this short keep the springs calm on a slow frame. */
export const stepSeconds = 1 / 240;
/** After a pause, such as the first frame, nothing jumps ahead. */
export const longestFrame = 0.05;

/** Not inside the frame it is for: the React Compiler would take it out of there, and iOS then closes the app. */
const clamp = (value: number, most: number) => {
  'worklet';
  return Math.max(-most, Math.min(most, value));
};

/** One side of a box that moves. */
function MovingSide({
  side,
  size,
  looks,
  stance,
}: {
  side: Side;
  size: BoxSize;
  looks: BoxLooks;
  stance: SharedValue<Stance>;
}) {
  const place = useAnimatedStyle(() => {
    const matrix = sideMatrix(boxMatrix(size, stance.get()), side, size);
    return {
      opacity: isSeen(matrix) ? 1 : 0,
      transform: [isWeb ? { matrix3d: matrix } : { matrix }],
    } as unknown as ViewStyle;
  });
  return (
    <Moving.View style={[sideStyle(side, size), place]}>
      <SideArt side={side} size={size} looks={looks} />
    </Moving.View>
  );
}

/**
 * iOS draws only what moved again, and leaves out the soft edge of a tilted side, so faint lines stayed
 * behind the box. This is a little larger, moves along, and is as good as invisible, so they go with it.
 */
export function RedrawMargin({ size }: { size: BoxSize }) {
  const wide = (size.width + size.height) * 1.1;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -wide / 2,
        top: -wide / 2,
        width: wide,
        height: wide,
        backgroundColor: 'rgba(0, 0, 0, 0.004)',
      }}
    />
  );
}

/** All sides of a box, each turned to its place. Only those that face the player are seen. */
const Sides = ({ stance, ...box }: { size: BoxSize; looks: BoxLooks; stance: SharedValue<Stance> }) => (
  <>
    <RedrawMargin size={box.size} />
    {sides.map((side) => (
      <MovingSide key={side} side={side} stance={stance} {...box} />
    ))}
  </>
);

/** A box that turns from one pose to the next with a little hop, and says when it stands. */
export function TurningBox({
  looks,
  size,
  from,
  to,
  onDone,
}: {
  looks: BoxLooks;
  size: BoxSize;
  from: Pose;
  to: Pose;
  onDone: () => void;
}) {
  const stance = useSharedValue<Stance>(stances[from]);
  const up = useSharedValue(0);
  const speed = useSharedValue({ yaw: 0, roll: 0, up: 170, isDone: false });
  const goal = stances[to];
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const v = { ...speed.get() };
    if (v.isDone) return;
    const now = { ...stance.get() };
    let high = up.get();
    let left = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    // Springs only behave in small steps. So a slow picture is worked out in several of them, instead of
    // one leap that would throw the box about.
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      // Turning and rolling pull toward the new way it stands. Up and down is a small hop: it falls, and
      // bounces a little.
      v.yaw += ((goal.yaw - now.yaw) * 150 - 16 * v.yaw) * dt;
      now.yaw += v.yaw * dt;
      v.roll += ((goal.roll - now.roll) * 150 - 17 * v.roll) * dt;
      now.roll += v.roll * dt;
      v.up -= 1500 * dt;
      high += v.up * dt;
      if (high < 0) {
        high = 0;
        v.up = v.up < -70 ? -v.up * 0.3 : 0;
      }
    }
    // Done when it stands and hardly moves any more.
    v.isDone =
      high === 0 &&
      Math.abs(goal.yaw - now.yaw) + Math.abs(goal.roll - now.roll) < 0.4 &&
      Math.abs(v.yaw) + Math.abs(v.roll) < 6;
    stance.set(now);
    up.set(high);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onDone);
  });
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: -up.get() }] }));
  return (
    <Moving.View style={lifted}>
      <Sides looks={looks} size={size} stance={stance} />
    </Moving.View>
  );
}

/** How long a box shows that it can be turned. */
export const peekMs = 620;
/** Not inside the frame, for the same reason as `clamp`. 0 at both ends and 1 in the middle, softly. */
const swell = (part: number) => {
  'worklet';
  return part <= 0 || part >= 1 ? 0 : Math.sin(part * Math.PI) ** 2;
};

/** Turns a little to the side and back again, as if someone was about to turn it. */
export function PeekingBox({ looks, size, pose }: { looks: BoxLooks; size: BoxSize; pose: Pose }) {
  const rests = stances[pose];
  const stance = useSharedValue<Stance>(rests);
  const time = useSharedValue(0);
  const by = pose === 'lying' ? 46 : pose === 'spine' ? -30 : 30;
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const now = time.get() + Math.min(50, timeSincePreviousFrame ?? 16);
    time.set(now);
    stance.set({ ...rests, yaw: rests.yaw + by * swell(now / peekMs) });
  });
  return <Sides looks={looks} size={size} stance={stance} />;
}

export type Point = { x: number; y: number };

/** The pop shakes this long. */
const shakeSeconds = 0.2;
/** Boxes that were let go together leave the hand one after another. */
const betweenSeconds = 0.07;
/** How much a box grows on its shelf while it is held, and how large it is in the hand. */
export const boxGrowsBy = 0.05;
const carriedSize = 1.08;

/**
 * A box in the hand. It stays right under the finger, and its weight only shows in how it swings and tips
 * with the movement. Then it drops into its place or into the bin. All of it runs beside the app's own code, so
 * it stays smooth while the shelves make room.
 */
export function HeldBox({
  testID,
  looks,
  size,
  pose,
  start,
  lead,
  trail,
  turnsTo,
  weight,
  pops,
  offset,
  passing,
  home,
  falls,
  isSmall,
  isLeaving,
  onHome,
  children,
}: PropsWithChildren<{
  testID: string;
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** The middle of the box on the page when it was picked up. */
  start: Point;
  /** The same for the one under the finger, which the others follow. */
  lead: Point;
  /** 0 for that one, and 1 for the one right behind it. */
  trail: number;
  /** It goes home by itself, not out of a hand, and turns to how it stands there. */
  turnsTo?: Pose;
  /** How many more are in the hand. Together they swing more slowly. */
  weight: number;
  /** It grew while it was held, and now it pops with one small shake. */
  pops: boolean;
  /** How far the finger went since. */
  offset: RNAnimated.ValueXY;
  /** How fast the shelves go by under it. It hangs back a little with them, and never lands elsewhere for it. */
  passing?: RNAnimated.ValueXY;
  /** Let go: the middle of the place it goes to. */
  home: Point | null;
  /** Dropped in the bin: the middle of that. */
  falls: Point | null;
  /** Close to the bin, so the bin stays in sight. */
  isSmall: boolean;
  /** Let go over a shelf that is shut. */
  isLeaving: boolean;
  onHome: () => void;
}>) {
  const stance = useSharedValue<Stance>(stances[pose]);
  const at = useSharedValue({ x: start.x, y: start.y, size: pops ? 1 + boxGrowsBy : 1, shown: 1, shake: 0 });
  const finger = useSharedValue<Point>({ x: 0, y: 0 });
  /** How far it is from where the finger has the first one, and where the finger was a moment ago. */
  const off = useSharedValue({ x: start.x - lead.x, y: start.y - lead.y, vx: 0, vy: 0, wasX: 0, wasY: 0 });
  const speed = useSharedValue({
    x: 0,
    y: 0,
    yaw: 0,
    lean: 0,
    roll: 0,
    tip: 0,
    size: pops ? 2.6 : 1.4,
    age: 0,
    time: 0,
    falls: false,
    isDone: false,
  });
  // Another finger can turn it on the way.
  const goal = stances[turnsTo ?? pose];
  const rolled = stances[pose].roll;
  const calm = isMotionReduced();
  useEffect(() => {
    const listener = offset.addListener((by) => finger.set({ x: by.x, y: by.y }));
    return () => offset.removeListener(listener);
  }, [offset, finger]);
  const wind = useSharedValue<Point>({ x: 0, y: 0 });
  useEffect(() => {
    const listener = passing?.addListener((by) => wind.set({ x: by.x, y: by.y }));
    return () => {
      if (listener) passing?.removeListener(listener);
    };
  }, [passing, wind]);
  // Not inside the frame, for the same reason as `clamp`.
  const behind = turnsTo ? { x: 0, y: 0 } : { x: Math.min(trail, 3) * 9, y: Math.min(trail, 3) * -8 };
  const waits = trail * betweenSeconds;
  /** Slower to swing with more in the hand. */
  const heavy = 1 / (1 + Math.min(4, weight) * 0.12);
  const swing = calm ? 0 : 1;
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const v = { ...speed.get() };
    if (v.isDone) return;
    const now = { ...at.get() };
    const held = { ...stance.get() };
    const by = finger.get();
    const frame = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    v.age += frame;
    const turn = v.age / shakeSeconds;
    now.shake = pops && swing > 0 && turn < 1 ? 4.2 * Math.sin(turn * Math.PI * 3) * (1 - turn * 0.6) : 0;
    if (home || falls) v.time += frame;
    const goes = v.time > waits;
    if (calm && home) {
      // Without movement it just stands there, until the shelf has it too.
      at.set({ ...now, x: home.x, y: home.y, size: 1, shown: 1, shake: 0 });
      stance.set(goal);
      speed.set({ ...v, isDone: true });
      scheduleOnRN(onHome);
      return;
    }
    // It comes down from a little above its place.
    const to = home ? { x: home.x, y: home.y - 16 } : now;
    const gap = { ...off.get() };
    const isCarried = !(goes && (home || falls));
    if (isCarried && frame > 0) {
      // The finger says where it is without any delay. How fast it goes is only for the swing, and evened out.
      const even = Math.min(1, frame * 20);
      v.x += ((by.x - gap.wasX) / frame - v.x) * even;
      v.y += ((by.y - gap.wasY) / frame - v.y) * even;
    }
    gap.wasX = by.x;
    gap.wasY = by.y;
    // It dies down by itself once nothing scrolls any more.
    const blows = wind.get();
    const fades = Math.exp(-frame * 9);
    if (blows.x !== 0 || blows.y !== 0) {
      const next = { x: blows.x * fades, y: blows.y * fades };
      wind.set(Math.abs(next.x) + Math.abs(next.y) < 1 ? { x: 0, y: 0 } : next);
    }
    // The ones behind fan out a little while they move.
    const aside = {
      x: behind.x - clamp(v.x * 0.012, 7) * Math.min(trail, 3) * swing + clamp(blows.x * 0.012, 10) * swing,
      y: behind.y - 10 - (isSmall ? 34 : 0) + clamp(blows.y * 0.012, 10) * swing,
    };
    let left = frame;
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      if (falls && goes) {
        // A little hop, and in it goes.
        if (!v.falls) {
          v.falls = true;
          v.y = -430;
          v.lean = -260;
        }
        v.y += 2900 * dt;
        now.y += v.y * dt;
        v.x += ((falls.x - now.x) * 140 - 16 * v.x) * dt;
        now.x += v.x * dt;
        held.lean += v.lean * dt;
        now.size += (0.3 - now.size) * Math.min(1, dt * 7);
        if (v.y > 0 && now.y > falls.y + 10) now.shown = 0;
        continue;
      }
      if (isCarried) {
        gap.vx += ((aside.x - gap.x) * 420 - 34 * gap.vx) * dt;
        gap.x += gap.vx * dt;
        gap.vy += ((aside.y - gap.y) * 420 - 34 * gap.vy) * dt;
        gap.y += gap.vy * dt;
        now.x = lead.x + by.x + gap.x;
        now.y = lead.y + by.y + gap.y;
      } else {
        v.x += ((to.x - now.x) * 400 - 35 * v.x) * dt;
        now.x += v.x * dt;
        if (v.falls && home) {
          v.y += 1500 * dt;
          now.y += v.y * dt;
          if (now.y >= home.y) v.isDone = true;
        } else {
          v.y += ((to.y - now.y) * 400 - 35 * v.y) * dt;
          now.y += v.y * dt;
        }
      }
      const lean = home ? 0 : (clamp(v.x * 0.028, 24) - clamp(blows.x * 0.02, 16)) * swing + trail * 2.5;
      v.lean += ((lean - held.lean) * (home ? 220 : 120 * heavy) - (home ? 22 : 8.5) * v.lean) * dt;
      held.lean += v.lean * dt;
      v.tip +=
        (((home ? 0 : (clamp(-v.y * 0.026, 26) + clamp(blows.y * 0.022, 20)) * swing) - held.tip) * 150 -
          (home ? 22 : 11) * v.tip) *
        dt;
      held.tip += v.tip * dt;
      // In the hand it shows more of its front, and turns into the way it goes.
      const yaw = home
        ? goal.yaw
        : pose === 'lying'
          ? 90
          : (pose === 'spine' ? 66 : 12) + clamp(v.x * 0.026, 20) * swing;
      v.yaw += ((yaw - held.yaw) * (home ? 200 : 140) - (home ? 26 : 13) * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      const roll = home ? goal.roll : rolled;
      v.roll += ((roll - held.roll) * 220 - 26 * v.roll) * dt;
      held.roll += v.roll * dt;
      const large = home ? 1 : isLeaving ? 0.4 : (isSmall ? 0.75 : carriedSize) - trail * 0.02;
      v.size += ((large - now.size) * 260 - 20 * v.size) * dt;
      now.size += v.size * dt;
    }
    if (isLeaving) now.shown = Math.max(0, now.shown - frame * 8);
    if (home && goes) {
      if (!v.falls && Math.hypot(to.x - now.x, to.y - now.y) < 5 && Math.hypot(v.x, v.y) < 260) {
        v.falls = true;
        v.y = Math.max(v.y, 170);
      }
      // Something in the way never keeps it from landing.
      if (v.time > waits + 0.55) v.isDone = true;
      if (v.isDone) {
        now.x = home.x;
        now.y = home.y;
        now.size = 1;
        now.shake = 0;
        Object.assign(held, goal);
      }
    }
    at.set(now);
    off.set(gap);
    stance.set(held);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onHome);
  });
  const reach = Math.round(size.width + size.height);
  const place = useAnimatedStyle(() => {
    const now = at.get();
    return {
      opacity: now.shown,
      transform: [
        { translateX: now.x },
        { translateY: now.y },
        { scale: now.size },
        { rotate: `${now.shake}deg` },
      ],
    };
  });
  return (
    <Moving.View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      // With a size and around the same middle. Without one, iOS can leave out what is above or left of it while it moves.
      style={[
        { position: 'absolute', left: -reach, top: -reach, width: 2 * reach, height: 2 * reach },
        place,
      ]}>
      <View style={{ position: 'absolute', left: reach, top: reach }}>
        {/* A layer of its own, or iOS lets the box's depth cut into what is drawn on it. */}
        <View collapsable={false}>
          <Sides looks={looks} size={size} stance={stance} />
        </View>
        {children}
      </View>
    </Moving.View>
  );
}
