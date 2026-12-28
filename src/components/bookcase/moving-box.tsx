import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View, type Animated as RNAnimated, type ViewStyle } from 'react-native';
import Moving, {
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  backMatrix,
  boxMatrix,
  isSeen,
  nearer,
  sideMatrix,
  sides,
  stances,
  upClose,
  type BoxSize,
  type Side,
  type Stance,
} from '@/domain/bookcase';
import type { Pose } from '@/domain/shelf';
import { isStill } from '@/state/feel';

import { grownBy } from '../feel';
import { isWeb, SideArt, sideStyle, type BoxLooks } from './box';

/** Steps this short keep the springs calm on a slow frame. */
const stepSeconds = 1 / 240;
/** After a pause, such as the first frame, nothing jumps ahead. */
const longestFrame = 0.05;

/** Not inside the frame it is for: the React Compiler would take it out of there, and iOS then closes the app. */
const clamp = (value: number, most: number) => {
  'worklet';
  return Math.max(-most, Math.min(most, value));
};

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
function Around({ size }: { size: BoxSize }) {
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

const Sides = ({ stance, ...box }: { size: BoxSize; looks: BoxLooks; stance: SharedValue<Stance> }) => (
  <>
    <Around size={box.size} />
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
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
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

export type Point = { x: number; y: number };

/** The pop shakes this long. */
const shakeSeconds = 0.2;
/** Boxes that were let go together leave the hand one after another. */
const betweenSeconds = 0.07;

/**
 * A box in the hand. It hangs from the finger with some weight: it trails a little, swings and tips with
 * the movement, and drops into its place or into the bin. All of it runs beside the app's own code, so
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
  weight,
  pops,
  offset,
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
  /** How many more are in the hand. Together they are slower. */
  weight: number;
  /** It grew while it was held, and now it pops with one small shake. */
  pops: boolean;
  /** How far the finger went since. */
  offset: RNAnimated.ValueXY;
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
  const at = useSharedValue({ x: start.x, y: start.y, size: pops ? 1 + grownBy : 1, shown: 1, shake: 0 });
  const finger = useSharedValue<Point>({ x: 0, y: 0 });
  const speed = useSharedValue({
    x: 0,
    y: 0,
    yaw: 0,
    lean: 0,
    tip: 0,
    size: pops ? 5.2 : 2,
    age: 0,
    time: 0,
    falls: false,
    isDone: false,
  });
  const [goal] = useState(() => stances[pose]);
  const calm = isStill();
  useEffect(() => {
    const listener = offset.addListener((by) => finger.set({ x: by.x, y: by.y }));
    return () => offset.removeListener(listener);
  }, [offset, finger]);
  // Not inside the frame, for the same reason as `clamp`.
  const behind = { x: Math.min(trail, 3) * 9, y: Math.min(trail, 3) * -8 };
  const waits = trail * betweenSeconds;
  const pull = 420 / (1 + Math.min(4, weight) * 0.12) - trail * 45;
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
    // It comes down from a little above its place.
    const to =
      home && goes
        ? { x: home.x, y: home.y - 16 }
        : { x: lead.x + by.x + behind.x, y: lead.y + by.y - 10 + behind.y - (isSmall ? 34 : 0) };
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
      const [k, drag] = home && goes ? [400, 35] : [pull, 30];
      v.x += ((to.x - now.x) * k - drag * v.x) * dt;
      now.x += v.x * dt;
      if (v.falls && home) {
        v.y += 1500 * dt;
        now.y += v.y * dt;
        if (now.y >= home.y) v.isDone = true;
      } else {
        v.y += ((to.y - now.y) * k - drag * v.y) * dt;
        now.y += v.y * dt;
      }
      const lean = home ? 0 : clamp(v.x * 0.028, 24) * swing + trail * 2.5;
      v.lean += ((lean - held.lean) * (home ? 220 : 120) - (home ? 22 : 8.5) * v.lean) * dt;
      held.lean += v.lean * dt;
      v.tip += (((home ? 0 : clamp(-v.y * 0.026, 26) * swing) - held.tip) * 150 - (home ? 22 : 11) * v.tip) * dt;
      held.tip += v.tip * dt;
      // In the hand it shows more of its front, and turns into the way it goes.
      const yaw = home
        ? goal.yaw
        : pose === 'lying'
          ? 90
          : (pose === 'spine' ? 66 : 12) + clamp(v.x * 0.026, 20) * swing;
      v.yaw += ((yaw - held.yaw) * (home ? 200 : 140) - (home ? 26 : 13) * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      const large = home ? 1 : isLeaving ? 0.4 : (isSmall ? 0.75 : 1.13) - trail * 0.02;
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
    stance.set(held);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onHome);
  });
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
      style={[{ position: 'absolute', left: 0, top: 0 }, place]}>
      <View>
        <Sides looks={looks} size={size} stance={stance} />
        {children}
      </View>
    </Moving.View>
  );
}

type UpCloseProps = PropsWithChildren<{
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** The middle of its place on the shelf, on the page. */
  start: Point;
  /** Where its back ends up. */
  page: { x: number; y: number; width: number; height: number };
  /** On its way back: the middle of its place, or false when that is out of sight. */
  home: Point | false | null;
  onHome: () => void;
  /** Something over the page behind it, which gets darker as it comes closer. */
  shade: (style: ViewStyle) => ReactNode;
}>;

/**
 * A box that comes off its shelf, turns around and comes up close, until its back is the whole page.
 * `children` is what is on the back, laid out at that size. On the way back it can be turned around at
 * any moment, because the springs go on from where it is.
 */
export function UpCloseBox({ looks, size, pose, start, page, home, onHome, shade, children }: UpCloseProps) {
  const calm = isStill();
  const middle = { x: page.x + page.width / 2, y: page.y + page.height / 2 };
  // How much larger than on its shelf. The back is nearer, which already makes it a little larger.
  const near = nearer(size);
  const grown = { x: page.width / size.width / near, y: page.height / size.height / near };
  const stance = useSharedValue<Stance>(calm ? upClose : stances[pose]);
  const at = useSharedValue(calm ? { ...middle, near: 1, shown: 1 } : { ...start, near: 0, shown: 1 });
  const speed = useSharedValue({
    x: 0,
    y: calm ? 0 : -420,
    yaw: calm ? 0 : -90,
    roll: 0,
    lean: calm ? 0 : 70,
    tip: 0,
    near: calm ? 0 : 2.5 / (page.width / size.width),
    time: 0,
    isDone: false,
  });
  const goal = home === null ? upClose : stances[pose];
  const goes = home === null ? middle : home ? { x: home.x, y: home.y - 10 } : { x: middle.x, y: middle.y + 60 };
  const isHome = home !== null;
  const isLost = home === false;
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const v = { ...speed.get() };
    if (v.isDone) return;
    const now = { ...at.get() };
    const held = { ...stance.get() };
    const frame = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    if (calm) {
      if (isHome) v.isDone = true;
      else {
        now.x = goes.x;
        now.y = goes.y;
      }
    }
    let left = calm ? 0 : frame;
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      // Quick on the way, and soft at the end.
      v.x += ((goes.x - now.x) * (isHome ? 380 : 260) - (isHome ? 36 : 29) * v.x) * dt;
      now.x += v.x * dt;
      v.y += ((goes.y - now.y) * (isHome ? 380 : 260) - (isHome ? 36 : 27) * v.y) * dt;
      now.y += v.y * dt;
      v.yaw += ((goal.yaw - held.yaw) * (isHome ? 230 : 190) - (isHome ? 28 : 22) * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      v.roll += ((goal.roll - held.roll) * 220 - 26 * v.roll) * dt;
      held.roll += v.roll * dt;
      v.lean += (-held.lean * 190 - 17 * v.lean) * dt;
      held.lean += v.lean * dt;
      v.tip += ((goal.tip - held.tip) * 200 - 26 * v.tip) * dt;
      held.tip += v.tip * dt;
      v.near += (((isHome ? 0 : 1) - now.near) * (isHome ? 300 : 210) - (isHome ? 33 : 25) * v.near) * dt;
      now.near += v.near * dt;
    }
    if (isHome) {
      v.time += frame;
      if (isLost) now.shown = Math.max(0, now.shown - frame * 5);
      const isThere =
        Math.hypot(goes.x - now.x, goes.y - now.y) < 3 && Math.abs(goal.yaw - held.yaw) < 4 && now.near < 0.03;
      if (isLost ? now.shown === 0 : isThere || v.time > 0.6) v.isDone = true;
    } else if (
      Math.hypot(goes.x - now.x, goes.y - now.y) + Math.abs(goal.yaw - held.yaw) < 0.3 &&
      Math.abs(1 - now.near) < 0.0008 &&
      Math.hypot(v.x, v.y) + Math.abs(v.yaw) < 2
    ) {
      // Exactly flat, so its letters and buttons are where they seem to be.
      now.x = goes.x;
      now.y = goes.y;
      now.near = 1;
      Object.assign(held, goal);
      Object.assign(v, { x: 0, y: 0, yaw: 0, roll: 0, lean: 0, tip: 0, near: 0 });
    }
    at.set(now);
    stance.set(held);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onHome);
  });
  const place = useAnimatedStyle(() => {
    const now = at.get();
    return {
      opacity: now.shown,
      transform: [
        { translateX: now.x },
        { translateY: now.y },
        { scaleX: 1 + (grown.x - 1) * now.near },
        { scaleY: 1 + (grown.y - 1) * now.near },
      ],
    };
  });
  const dark = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(0.7, at.get().near * 0.7)) }));
  const back = useAnimatedStyle(() => {
    const matrix = backMatrix(boxMatrix(size, stance.get()), size, page);
    return {
      opacity: isSeen(matrix) ? 1 : 0,
      transform: [isWeb ? { matrix3d: matrix } : { matrix }],
    } as unknown as ViewStyle;
  });
  // A faint, soft light that goes with the turn. It is gone once the back is there.
  const light = useAnimatedStyle(() => {
    const turnedBy = Math.max(0, Math.min(1, (stance.get().yaw - 90) / 85));
    return {
      opacity: 4 * turnedBy * (1 - turnedBy),
      transform: [{ translateX: page.width * (turnedBy * 1.1 - 0.35) }, { skewX: '-14deg' }],
    };
  });
  return (
    <>
      {shade(dark as ViewStyle)}
      <Moving.View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, top: 0 }, place]}>
        <View pointerEvents="box-none">
          <View pointerEvents="none">
            <Sides looks={looks} size={size} stance={stance} />
          </View>
          <Moving.View
            pointerEvents={isHome ? 'none' : 'auto'}
            style={[
              {
                position: 'absolute',
                left: -page.width / 2,
                top: -page.height / 2,
                width: page.width,
                height: page.height,
              },
              back,
            ]}>
            {children}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
              <Moving.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: page.width * 0.4 }, light]}>
                {/* Each one lies in the one before it, which makes its sides soft. */}
                {[0, 14, 28].map((side) => (
                  <View
                    key={side}
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${side}%`,
                      right: `${side}%`,
                      backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    }}
                  />
                ))}
              </Moving.View>
            </View>
          </Moving.View>
        </View>
      </Moving.View>
    </>
  );
}
