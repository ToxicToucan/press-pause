import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Animated, PanResponder, View, type StyleProp, type ViewStyle } from 'react-native';

import { buzz, isStill } from '@/state/feel';

/** One value for as long as the component lives. The browser preview lacks React Native's own hook. */
export const useMovement = (start: number) => useState(() => new Animated.Value(start))[0];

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

/** Time for a page on top to get out of the way. */
const pageCloses = 450;

/**
 * Pops when `value` changes, never when it first shows. A change from `behind` waits a moment,
 * because it happens under a page that is still closing.
 */
export function Pop({
  value,
  behind,
  children,
}: PropsWithChildren<{ value: string | boolean; behind?: string }>) {
  const size = useMovement(1);
  const before = useRef(value);
  useEffect(() => {
    if (before.current === value) return;
    const wait = before.current === behind ? pageCloses : 0;
    before.current = value;
    if (isStill()) return;
    const pop = Animated.sequence([
      Animated.delay(wait),
      Animated.timing(size, { toValue: 1.3, duration: 70, useNativeDriver: true }),
      Animated.timing(size, { toValue: 0.92, duration: 70, useNativeDriver: true }),
      Animated.timing(size, { toValue: 1, duration: 70, useNativeDriver: true }),
    ]);
    pop.start();
  }, [value, behind, size]);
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

/** Something that shows up over the page: it takes its place in three jumps. */
export function Arrive({
  from,
  style,
  children,
}: {
  from: 'small' | 'below';
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const [start] = useState(() => (isStill() ? 1 : 0));
  const there = useMovement(start);
  useEffect(() => {
    if (start === 1) return;
    const jumps = Animated.sequence(
      [0.4, 0.75, 1].map((toValue) =>
        Animated.timing(there, { toValue, duration: 0, delay: stepMs, useNativeDriver: true }),
      ),
    );
    jumps.start();
    return () => jumps.stop();
  }, [start, there]);
  const move =
    from === 'small'
      ? { scale: there.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }
      : { translateY: there.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) };
  return <Animated.View style={[style, { transform: [move] }]}>{children}</Animated.View>;
}

/** Far enough, or fast enough, to be meant. */
const swipeAway = { distance: 60, speed: 0.5 };

/** Something that goes when it is swiped to either side or down. Taps inside still work. */
export function SwipeAway({
  onGone,
  style,
  children,
}: PropsWithChildren<{ onGone: () => void; style?: StyleProp<ViewStyle> }>) {
  const [{ at, handlers }] = useState(() => {
    const moved = new Animated.ValueXY();
    const back = () =>
      Animated.timing(moved, { toValue: { x: 0, y: 0 }, duration: 120, useNativeDriver: false }).start();
    const { panHandlers } = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => Math.abs(dx) > 8 || dy > 8,
      onPanResponderMove: (_, { dx, dy }) =>
        moved.setValue(Math.abs(dx) > Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: Math.max(0, dy) }),
      onPanResponderRelease: (_, { dx, dy, vx, vy }) => {
        const sideways = Math.abs(dx) > Math.abs(dy);
        const far = sideways ? Math.abs(dx) : dy;
        // Turning back at the end means it should stay.
        const speed = sideways ? vx * Math.sign(dx) : vy;
        if (far > 8 && speed > -swipeAway.speed && (far > swipeAway.distance || speed > swipeAway.speed))
          onGone();
        else back();
      },
      onPanResponderTerminate: back,
    });
    return { at: moved, handlers: panHandlers };
  });
  return (
    <Animated.View {...handlers} style={[style, { transform: at.getTranslateTransform() }]}>
      {children}
    </Animated.View>
  );
}

/** Longer than any save takes. */
const saveTakes = 1000;

/**
 * Shows a tick as soon as it is tapped, while the save is still going. The saved value takes over
 * when it comes, or when the save failed and it never does.
 */
export function useEarly(saved: boolean): [boolean, () => void] {
  const [early, setEarly] = useState<{ saved: boolean } | null>(null);
  useEffect(() => {
    if (!early) return;
    const timer = setTimeout(() => setEarly(null), saveTakes);
    return () => clearTimeout(timer);
  }, [early]);
  return [early && early.saved === saved ? !saved : saved, () => setEarly({ saved })];
}

/** Long enough to see what was ticked. */
const staysMs = 450;

/** Ids of what was finished just now. A list keeps them where they were for a moment. */
export function useLingering(items: { id: string; doneAt: string | null }[]): string[] {
  const [before, setBefore] = useState(items);
  const [staying, setStaying] = useState<string[]>([]);
  if (before !== items) {
    setBefore(items);
    const finished = items.filter(
      ({ id, doneAt }) => doneAt && before.some((old) => old.id === id && !old.doneAt),
    );
    if (finished.length > 0 && !isStill()) setStaying(finished.map(({ id }) => id));
  }
  useEffect(() => {
    if (staying.length === 0) return;
    const timer = setTimeout(() => setStaying([]), staysMs);
    return () => clearTimeout(timer);
  }, [staying]);
  return staying;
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
