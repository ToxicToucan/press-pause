import { useEffect, useState } from 'react';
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
} from '@/domain/bookcase';
import type { Pose } from '@/domain/shelf';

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

/**
 * A box in the hand. It hangs from the finger with some weight: it trails a little, swings and tips with
 * the movement, and lands with a small thud. All of it runs beside the app's own code, so it stays
 * smooth while the shelves make room.
 */
export function HeldBox({
  looks,
  size,
  pose,
  start,
  offset,
  home,
  isLeaving,
  onHome,
}: {
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** The middle of the box on the page when it was picked up. */
  start: Point;
  /** How far the finger went since. */
  offset: RNAnimated.ValueXY;
  /** Let go: the middle of the place it goes to. */
  home: Point | null;
  /** Dropped in the bin. */
  isLeaving: boolean;
  onHome: () => void;
}) {
  const stance = useSharedValue<Stance>(stances[pose]);
  const at = useSharedValue({ x: start.x, y: start.y, size: 1, shown: 1 });
  const finger = useSharedValue<Point>({ x: 0, y: 0 });
  const speed = useSharedValue({ x: 0, y: 0, yaw: 0, lean: 0, tip: 0, size: 3.2, time: 0, falls: false, isDone: false });
  const [goal] = useState(() => stances[pose]);
  useEffect(() => {
    const listener = offset.addListener((by) => finger.set({ x: by.x, y: by.y }));
    return () => offset.removeListener(listener);
  }, [offset, finger]);
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const v = { ...speed.get() };
    if (v.isDone) return;
    const now = { ...at.get() };
    const held = { ...stance.get() };
    const by = finger.get();
    const frame = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    // It comes down from a little above its place.
    const to = home ? { x: home.x, y: home.y - 14 } : { x: start.x + by.x, y: start.y + by.y - 10 };
    let left = frame;
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      const [pull, drag] = home ? [330, 34] : [420, 31];
      v.x += ((to.x - now.x) * pull - drag * v.x) * dt;
      now.x += v.x * dt;
      if (v.falls && home) {
        v.y += 1500 * dt;
        now.y += v.y * dt;
        if (now.y > home.y) {
          now.y = home.y;
          v.y = v.y > 90 ? -v.y * 0.3 : 0;
          v.isDone = v.y === 0;
        }
      } else {
        v.y += ((to.y - now.y) * pull - drag * v.y) * dt;
        now.y += v.y * dt;
      }
      v.lean += (((home ? 0 : clamp(v.x * 0.02, 20)) - held.lean) * 130 - (home ? 20 : 10) * v.lean) * dt;
      held.lean += v.lean * dt;
      v.tip += (((home ? 0 : clamp(-v.y * 0.022, 22)) - held.tip) * 150 - (home ? 22 : 13) * v.tip) * dt;
      held.tip += v.tip * dt;
      // In the hand it shows more of its front, and turns into the way it goes.
      const yaw = home ? goal.yaw : pose === 'lying' ? 90 : (pose === 'spine' ? 66 : 12) + clamp(v.x * 0.02, 16);
      v.yaw += ((yaw - held.yaw) * 140 - (home ? 22 : 15) * v.yaw) * dt;
      held.yaw += v.yaw * dt;
      v.size += (((home ? 1 : isLeaving ? 0.4 : 1.13) - now.size) * 260 - 20 * v.size) * dt;
      now.size += v.size * dt;
    }
    if (isLeaving) now.shown = Math.max(0, now.shown - frame * 8);
    if (home) {
      v.time += frame;
      if (!v.falls && Math.hypot(to.x - now.x, to.y - now.y) < 4 && Math.hypot(v.x, v.y) < 170) {
        v.falls = true;
        v.y = Math.max(v.y, 40);
      }
      // Something in the way never keeps it from landing.
      if (v.time > 0.7) v.isDone = true;
      if (v.isDone) {
        now.x = home.x;
        now.y = home.y;
        now.size = 1;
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
      transform: [{ translateX: now.x }, { translateY: now.y }, { scale: now.size }],
    };
  });
  return (
    <Moving.View
      testID="held-game"
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      style={[{ position: 'absolute', left: 0, top: 0 }, place]}>
      <View>
        <Sides looks={looks} size={size} stance={stance} />
      </View>
    </Moving.View>
  );
}
