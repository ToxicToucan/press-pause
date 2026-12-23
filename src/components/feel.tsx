import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

import { buzz, isStill } from '@/state/feel';

/** One value for as long as the component lives. The browser preview lacks React Native's own hook. */
const useMovement = (start: number) => useState(() => new Animated.Value(start))[0];

/** Points to each side, a quarter of a second in all, so the menu never waits for it. */
const shakes = [-3, 3, -2, 2, 0];

/** Shakes a little and buzzes, then does what holding does. Give `style` to an Animated.View. */
export function useHeld(onHold: (() => void) | undefined) {
  const x = useMovement(0);
  const hold =
    onHold &&
    (() => {
      buzz('hold');
      if (!isStill()) {
        Animated.sequence(
          shakes.map((toValue) => Animated.timing(x, { toValue, duration: 50, useNativeDriver: true })),
        ).start();
      }
      onHold();
    });
  return { hold, style: { transform: [{ translateX: x }] } };
}

type HeldProps = {
  onHold: () => void;
  style?: StyleProp<ViewStyle>;
  /** Give `hold` to `onLongPress`. */
  children: (hold: () => void) => ReactNode;
};

/** For things in a list, where each one shakes by itself. */
export function Held({ onHold, style, children }: HeldProps) {
  const held = useHeld(onHold);
  return <Animated.View style={[style, held.style]}>{children(held.hold ?? onHold)}</Animated.View>;
}

/** Pops when `value` changes, never when it first shows. */
export function Pop({ value, children }: PropsWithChildren<{ value: string | boolean }>) {
  const size = useMovement(1);
  const before = useRef(value);
  useEffect(() => {
    if (before.current === value) return;
    before.current = value;
    if (isStill()) return;
    const pop = Animated.sequence([
      Animated.timing(size, { toValue: 1.3, duration: 70, useNativeDriver: true }),
      Animated.timing(size, { toValue: 0.92, duration: 70, useNativeDriver: true }),
      Animated.timing(size, { toValue: 1, duration: 70, useNativeDriver: true }),
    ]);
    pop.start();
  }, [value, size]);
  return <Animated.View style={{ transform: [{ scale: size }] }}>{children}</Animated.View>;
}

const stepMs = 40;
const steps = 3;

/** Opens and shuts in three jumps, like an old computer. Nothing moves when it first shows. */
export function Snap({ open, children }: { open: boolean; children: ReactNode }) {
  const goal = open ? steps : 0;
  const [step, setStep] = useState(goal);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (step === goal) return;
    const timer = setTimeout(
      () => setStep(isStill() ? goal : step + Math.sign(goal - step)),
      isStill() ? 0 : stepMs,
    );
    return () => clearTimeout(timer);
  }, [step, goal]);
  if (step === 0 && !open) return null;
  return (
    <View style={step < steps && { height: (height * step) / steps, overflow: 'hidden' }}>
      <View onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>{children}</View>
    </View>
  );
}

/** A window that has just filled the page gets there in the same three jumps. */
export function useGrowth(isFull: boolean) {
  const size = useMovement(1);
  useEffect(() => {
    if (!isFull || isStill()) return;
    size.setValue(0.88);
    Animated.sequence(
      [0.92, 0.96, 1].map((toValue) =>
        Animated.timing(size, { toValue, duration: 0, delay: stepMs, useNativeDriver: true }),
      ),
    ).start();
  }, [isFull, size]);
  return { scale: size };
}
