import { useLayoutEffect, useRef, type PropsWithChildren } from 'react';
import { Animated } from 'react-native';

import { isStill } from '@/state/feel';

import { useMovement } from '../feel';

type SlidesProps = PropsWithChildren<{
  /** Where it is on the shelf. When that changes, it slides there. */
  at: number;
  /** Something is about to land, and the room for it was made already. */
  isLanding: () => boolean;
}>;

/** A place on a shelf that moves along when what stands before it turns. */
export function Slides({ at, isLanding, children }: SlidesProps) {
  const slid = useMovement(0);
  const was = useRef(at);
  useLayoutEffect(() => {
    const by = was.current - at;
    was.current = at;
    if (by === 0 || isStill() || isLanding()) return;
    slid.setValue(by);
    Animated.spring(slid, { toValue: 0, stiffness: 190, damping: 22, mass: 1, useNativeDriver: true }).start();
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
};

type LeansProps = PropsWithChildren<Leaning & { height: number; width: number }>;

/** Leans a box over the lower corner that rests on the board. */
export function Leans({ rock, share, leans, height, width, children }: LeansProps) {
  const lean = useMovement(0);
  useLayoutEffect(() => {
    if (isStill()) return lean.setValue(leans);
    Animated.spring(lean, { toValue: leans, stiffness: 190, damping: 11, mass: 1, useNativeDriver: true }).start();
  }, [lean, leans]);
  const angle = Animated.add(lean, Animated.multiply(rock, share)).interpolate({
    inputRange: [-90, 90],
    outputRange: ['-90deg', '90deg'],
  });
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
          { translateX: width / 2 },
          { translateY: -height / 2 },
        ],
      }}>
      {children}
    </Animated.View>
  );
}
