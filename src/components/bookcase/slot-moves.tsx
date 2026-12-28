import { useLayoutEffect, useRef, type PropsWithChildren } from 'react';
import { Animated } from 'react-native';

import { isStill } from '@/state/feel';

import { useMovement } from '../feel';

type Props = PropsWithChildren<{
  /** Where it is on the shelf. When that changes, it slides there. */
  at: number;
  /** Something is about to land, and the room for it was made already. */
  isLanding: () => boolean;
  /** Goes up and down around 0 for a moment after something landed. */
  rock: Animated.Value;
  /** How much of that reaches this one, and to which side. */
  share: number;
  /** Degrees it leans by itself. */
  leans: number;
  height: number;
  width: number;
}>;

/** What moves a place on a shelf as a whole: sliding along, leaning, and a knock from a neighbor. */
export function SlotMoves({ at, isLanding, rock, share, leans, height, width, children }: Props) {
  const slid = useMovement(0);
  const lean = useMovement(0);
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
      style={{
        // Around the lower left corner, which rests on the board.
        transform: [
          { translateX: slid },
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
