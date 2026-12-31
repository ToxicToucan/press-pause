/** Small movements on a shelf: boxes that make room, lean over and land. */

import { useLayoutEffect, useRef, type PropsWithChildren } from 'react';
import { Animated, Easing } from 'react-native';

import { isMotionReduced } from '@/state/haptics';

import { useAnimatedNumber } from '@/components/touch/motion';

type SlidesProps = PropsWithChildren<{
  /** Where it is on the shelf. When that changes, it slides there. */
  at: number;
  /** Something is about to land, and the room for it was made already. */
  isLanding: () => boolean;
}>;

/** A place on a shelf that moves along when what stands before it turns. */
export function SlidingSpot({ at, isLanding, children }: SlidesProps) {
  const slid = useAnimatedNumber(0);
  const was = useRef(at);
  useLayoutEffect(() => {
    const by = was.current - at;
    was.current = at;
    if (by === 0 || isMotionReduced() || isLanding()) return;
    slid.setValue(by);
    Animated.spring(slid, {
      toValue: 0,
      stiffness: 190,
      damping: 22,
      mass: 1,
      useNativeDriver: true,
    }).start();
    // Only a new place starts it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  return <Animated.View style={{ transform: [{ translateX: slid }] }}>{children}</Animated.View>;
}

export type Leaning = {
  /** Goes up and down around 0 for a moment after something landed. */
  rock: Animated.Value;
  /** How much of that reaches this one, and to which side. */
  share: number;
  /** Degrees it leans by itself. */
  leans: number;
  /** Goes over 0 for a moment after something landed, and `isLanded` says that it was this one. */
  squash: Animated.Value;
  isLanded: boolean;
};

type LeansProps = PropsWithChildren<Leaning & { height: number; width: number }>;

/** Leans a box over the lower corner that rests on the board. */
export function LeaningBox({ rock, share, leans, squash, isLanded, height, width, children }: LeansProps) {
  const lean = useAnimatedNumber(0);
  useLayoutEffect(() => {
    if (isMotionReduced()) return lean.setValue(leans);
    Animated.spring(lean, {
      toValue: leans,
      stiffness: 190,
      damping: 11,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [lean, leans]);
  const angle = Animated.add(lean, Animated.multiply(rock, share)).interpolate({
    inputRange: [-90, 90],
    outputRange: ['-90deg', '90deg'],
  });
  const flat = Animated.multiply(squash, isLanded ? 1 : 0);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width,
        height,
        transform: [
          { translateX: -width / 2 },
          { translateY: height / 2 },
          { rotate: angle },
          { scaleY: Animated.subtract(1, flat) },
          { translateX: width / 2 },
          { translateY: -height / 2 },
        ],
      }}>
      {children}
    </Animated.View>
  );
}

/** Which way each bit of dust goes, in points, and how large it is. */
const bits = [
  { x: -44, y: -10, size: 7 },
  { x: -33, y: -20, size: 5 },
  { x: -26, y: -5, size: 8 },
  { x: -14, y: -15, size: 4 },
  { x: 15, y: -13, size: 5 },
  { x: 27, y: -6, size: 8 },
  { x: 35, y: -21, size: 5 },
  { x: 46, y: -9, size: 6 },
] as const;

/** A little dust from under a box that lands. Give it a new `key` for each landing. */
export function Dust({ color, force }: { color: string; force: number }) {
  const gone = useAnimatedNumber(0);
  useLayoutEffect(() => {
    const puff = Animated.timing(gone, {
      toValue: 1,
      duration: 360,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    puff.start();
    return () => puff.stop();
  }, [gone]);
  // A gentle one hardly raises any.
  const some = force < 0.95 ? bits.filter((_, at) => at % 2 === 0) : bits;
  return some.map(({ x, y, size }) => (
    <Animated.View
      key={x}
      style={{
        position: 'absolute',
        left: x * 0.6 - size / 2,
        top: -size,
        width: size,
        height: size,
        backgroundColor: color,
        opacity: gone.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.85, 0.7, 0] }),
        transform: [
          { translateX: Animated.multiply(gone, x * 0.6 * force) },
          { translateY: Animated.multiply(gone, y * force) },
        ],
      }}
    />
  ));
}
