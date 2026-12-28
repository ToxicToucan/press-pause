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
  laidFlat,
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

import { isWeb, SideArt, sideStyle, type BoxLooks } from './box';
import type { CasedBack } from './opening-case';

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

/**
 * What a box does after one tap, while a second one can still come: it leaves its place, grows and begins
 * to turn. Both its back and its next pose lie that way.
 */
const begun: Record<Pose, { yaw: number; up: number; size: number }> = {
  cover: { yaw: 40, up: 20, size: 1.14 },
  spine: { yaw: 24, up: 20, size: 1.14 },
  lying: { yaw: 0, up: 14, size: 1.1 },
};

/** A box that turns from one pose to the next with a little hop, and says when it stands. */
export function TurningBox({
  looks,
  size,
  from,
  to,
  hasBegun,
  onDone,
}: {
  looks: BoxLooks;
  size: BoxSize;
  from: Pose;
  to: Pose;
  /** With the first of two taps. */
  hasBegun: boolean;
  onDone: () => void;
}) {
  const first = hasBegun ? begun[from] : { yaw: 0, up: 0, size: 1 };
  const stance = useSharedValue<Stance>({ ...stances[from], yaw: stances[from].yaw + first.yaw });
  const up = useSharedValue(first.up);
  const large = useSharedValue(first.size);
  const speed = useSharedValue({ yaw: 0, roll: 0, up: hasBegun ? 60 : 170, isDone: false });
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
    large.set(1 + (large.get() - 1) * Math.exp(-14 * Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000)));
    up.set(high);
    speed.set(v);
    if (v.isDone) scheduleOnRN(onDone);
  });
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: -up.get() }, { scale: large.get() }] }));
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
    tip: 0,
    size: pops ? 2.6 : 1.4,
    age: 0,
    time: 0,
    falls: false,
    isDone: false,
  });
  const [goal] = useState(() => stances[turnsTo ?? pose]);
  const calm = isStill();
  useEffect(() => {
    const listener = offset.addListener((by) => finger.set({ x: by.x, y: by.y }));
    return () => offset.removeListener(listener);
  }, [offset, finger]);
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
    // The ones behind fan out a little while they move.
    const aside = {
      x: behind.x - clamp(v.x * 0.012, 7) * Math.min(trail, 3) * swing,
      y: behind.y - 10 - (isSmall ? 34 : 0),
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
      const lean = home ? 0 : clamp(v.x * 0.028, 24) * swing + trail * 2.5;
      v.lean += ((lean - held.lean) * (home ? 220 : 120 * heavy) - (home ? 22 : 8.5) * v.lean) * dt;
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
  /** It has left its place and begun to turn, and comes no further yet. */
  waits: boolean;
  /** On its way back: the middle of its place, or false when that is out of sight. */
  home: Point | false | null;
  onHome: () => void;
  /** Something over the page behind it, which gets darker as it comes closer. */
  shade: (style: ViewStyle) => ReactNode;
  /** While its case opens or shuts, the back goes where the lid of that is. */
  cased: SharedValue<CasedBack>;
  /** Behind the back, from its middle: the case. */
  behind?: ReactNode;
}>;

/**
 * A box that comes off its shelf, turns around and comes up close, until its back is the whole page.
 * `children` is what is on the back, laid out at that size. On the way back it can be turned around at
 * any moment, because the springs go on from where it is.
 */
export function UpCloseBox({ looks, size, pose, start, page, waits, home, onHome, shade, cased, behind, children }: UpCloseProps) {
  const calm = isStill();
  const middle = { x: page.x + page.width / 2, y: page.y + page.height / 2 };
  // How much larger than on its shelf. The back is nearer, which already makes it a little larger.
  const near = nearer(size);
  const grown = { x: page.width / size.width / near, y: page.height / size.height / near };
  const stance = useSharedValue<Stance>(calm ? upClose : stances[pose]);
  const at = useSharedValue(calm ? { ...middle, near: 1, shown: 1 } : { ...start, near: 0, shown: 1 });
  const speed = useSharedValue({
    x: 0,
    y: calm ? 0 : -260,
    yaw: calm ? 0 : 160,
    roll: 0,
    lean: calm ? 0 : 50,
    tip: 0,
    near: 0,
    time: 0,
    isDone: false,
  });
  const begins = begun[pose];
  const goal = home !== null ? stances[pose] : waits ? { ...stances[pose], yaw: stances[pose].yaw + begins.yaw } : upClose;
  const comes = waits ? (begins.size - 1) / (grown.x - 1) : 1;
  const goes = home === null ? waits ? { x: start.x, y: start.y - begins.up } : middle : home ? { x: home.x, y: home.y - 10 } : { x: middle.x, y: middle.y + 60 };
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
      v.x += ((goes.x - now.x) * (isHome ? 380 : 460) - (isHome ? 36 : 39) * v.x) * dt;
      now.x += v.x * dt;
      v.y += ((goes.y - now.y) * (isHome ? 380 : 460) - (isHome ? 36 : 37) * v.y) * dt;
      now.y += v.y * dt;
      v.yaw += ((goal.yaw - held.yaw) * (isHome ? 230 : 380) - (isHome ? 28 : 32) * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      v.roll += ((goal.roll - held.roll) * 220 - 26 * v.roll) * dt;
      held.roll += v.roll * dt;
      v.lean += (-held.lean * 190 - 17 * v.lean) * dt;
      held.lean += v.lean * dt;
      v.tip += ((goal.tip - held.tip) * 200 - 26 * v.tip) * dt;
      held.tip += v.tip * dt;
      v.near += (((isHome ? 0 : comes) - now.near) * (isHome ? 300 : 400) - (isHome ? 33 : 35) * v.near) * dt;
      now.near += v.near * dt;
    }
    if (isHome) {
      v.time += frame;
      if (isLost) now.shown = Math.max(0, now.shown - frame * 5);
      const isThere =
        Math.hypot(goes.x - now.x, goes.y - now.y) < 3 && Math.abs(goal.yaw - held.yaw) < 4 && now.near < 0.03;
      if (isLost ? now.shown === 0 : isThere || v.time > 0.6) v.isDone = true;
    } else if (
      !waits &&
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
    if (cased.get())
      return {
        opacity: 1,
        transform: [{ translateX: middle.x }, { translateY: middle.y }, { scaleX: 1 }, { scaleY: 1 }],
      };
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
  const sidesShown = useAnimatedStyle(() => ({ opacity: cased.get() ? 0 : 1 }));
  const back = useAnimatedStyle(() => {
    const lid = cased.get();
    if (lid)
      return {
        opacity: lid.opacity,
        transform: [isWeb ? { matrix3d: lid.matrix } : { matrix: lid.matrix }],
      } as unknown as ViewStyle;
    const now = stance.get();
    const matrix = backMatrix(boxMatrix(size, now), size, page);
    const isFlat = now.yaw === upClose.yaw && now.roll === upClose.roll && now.lean === upClose.lean && now.tip === upClose.tip;
    const shown = isFlat ? laidFlat(matrix) : matrix;
    return {
      opacity: isSeen(matrix) ? 1 : 0,
      transform: [isWeb ? { matrix3d: shown } : { matrix: shown }],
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
  // A second tap has to reach the shelf.
  const touches = waits ? 'none' : 'box-none';
  return (
    <>
      {shade(dark as ViewStyle)}
      <View pointerEvents="none" style={{ position: 'absolute', left: middle.x, top: middle.y }}>
        {behind}
      </View>
      {/* As large as its back, around the same middle: VoiceOver passes over what is in a view without a size. */}
      <Moving.View
        pointerEvents={touches}
        style={[
          { position: 'absolute', left: -page.width / 2, top: -page.height / 2, width: page.width, height: page.height },
          place,
        ]}>
        <View pointerEvents={touches} style={StyleSheet.absoluteFill}>
          <Moving.View pointerEvents="none" style={[{ position: 'absolute', left: page.width / 2, top: page.height / 2 }, sidesShown]}>
            <Sides looks={looks} size={size} stance={stance} />
          </Moving.View>
          <Moving.View
            pointerEvents={isHome || waits ? 'none' : 'auto'}
            style={[StyleSheet.absoluteFill, back]}>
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
