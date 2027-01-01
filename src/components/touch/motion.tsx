/** How things feel under a finger: growing when held, popping, sliding open and springing in. */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing as Ease,
  Keyboard,
  PanResponder,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Moving, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { Shift } from '@/domain/basics/boxes';
import { buzz, isMotionReduced } from '@/state/haptics';
import { isRightClick } from '@/state/mouse';

/** One value for as long as the component lives. The browser preview lacks React Native's own hook. */
export const useAnimatedNumber = (start: number) => useState(() => new Animated.Value(start))[0];

/** Points to each side, a quarter of a second in all, so the menu never waits for it. */
const shakes = [-3, 3, -2, 2, 0];

/** Shakes a little and buzzes, then does what holding does. Give `style` to an Animated.View. */
export function useShakeThenHold(onHold: (() => void) | undefined) {
  const x = useAnimatedNumber(0);
  const hold =
    onHold &&
    (() => {
      buzz('hold');
      if (!isMotionReduced()) {
        Animated.sequence(
          shakes.map((toValue) => Animated.timing(x, { toValue, duration: 50, useNativeDriver: true })),
        ).start();
      }
      onHold();
    });
  return { hold, style: { transform: [{ translateX: x }] } };
}

/** Until a held box or game is picked up. A little sooner than iOS, because its menu comes later. */
export const holdMs = 400;
/** A held box or game has grown by then. Holding on for this long opens its menu. */
const stayMs = 420;
/** The right button of a mouse asks for the menu, so nothing has to be waited for. */
export const stayTime = () => (isRightClick() ? 0 : stayMs);
/** A box of the bookcase comes off its shelf after this. It grows on the way there, so one sees it coming. */
export const boxHoldMs = 260;
/** A tap is over before it starts to grow. */
const growsAfterMs = 80;
/** How much larger it is by then. */
const grownBy = 0.09;

/** Grows while a finger is on it, until it is held for long enough. */
export function useGrowWhilePressed(by = grownBy) {
  const size = useAnimatedNumber(1);
  const running = useRef<Animated.CompositeAnimation>(undefined);
  const start = (next: Animated.CompositeAnimation) => {
    running.current?.stop();
    running.current = next;
    next.start();
  };
  return {
    size,
    grow: () => {
      if (isMotionReduced()) return;
      start(
        Animated.sequence([
          Animated.delay(growsAfterMs),
          Animated.timing(size, {
            toValue: 1 + by,
            duration: boxHoldMs - growsAfterMs,
            easing: Ease.in(Ease.quad),
            useNativeDriver: true,
          }),
        ]),
      );
    },
    shrink: () =>
      start(
        Animated.spring(size, { toValue: 1, stiffness: 420, damping: 20, mass: 1, useNativeDriver: true }),
      ),
  };
}

/** Grows, as something that can be moved does, and then does what holding on does. */
export function useGrowThenHold(onStay: () => void) {
  const size = useAnimatedNumber(1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const to = (toValue: number) =>
    Animated.spring(size, { toValue, stiffness: 320, damping: 18, mass: 1, useNativeDriver: true }).start();
  const hold = () => {
    buzz('hold');
    if (isMotionReduced()) return onStay();
    to(1.02);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      to(1);
      onStay();
    }, stayTime());
  };
  return { hold, style: { transform: [{ scale: size }] } };
}

type HeldProps = {
  onHold: () => void;
  style?: StyleProp<ViewStyle>;
  /** Give `hold` to `onLongPress`. */
  children: (hold: () => void) => ReactNode;
};

/** For things in a list, where each one shakes by itself. */
export function HoldToOpen({ onHold, style, children }: HeldProps) {
  const held = useShakeThenHold(onHold);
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
  const size = useAnimatedNumber(1);
  const before = useRef(value);
  useEffect(() => {
    if (before.current === value) return;
    const wait = before.current === behind ? pageCloses : 0;
    before.current = value;
    if (isMotionReduced()) return;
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

/** Opening runs a little past the end and settles. The spring looks done well before it is. */
const opening = { spring: { duration: 320, dampingRatio: 0.7 }, ends: 620 };
const shutMs = 190;
/** Nothing waits longer than this to be drawn. It then shows without moving. */
const longestDraw = 700;
/** A tall box would run far past its end, and everything under it with it. */
const mostPast = 10;

type SnapProps = {
  open: boolean;
  /** Shut, it stays there without any height. For while a finger is on it, or the touch would be lost. */
  keeps?: boolean;
  /** Open, it takes what room is left. */
  fills?: boolean;
  children: ReactNode;
};

/** A page is still being put together this long, and nothing on it moves meanwhile. */
const settles = 700;

/**
 * Takes the room left on the page, or gives it to another box. It moves as a box that opens or shuts
 * does, so when one shuts, the one above it grows by just as much.
 */
export function useFillRoom(fills: boolean) {
  const amount = useSharedValue(fills ? 1 : 0);
  const [since] = useState(() => Date.now());
  useEffect(() => {
    const to = fills ? 1 : 0;
    amount.set(
      isMotionReduced() || Date.now() - since < settles
        ? to
        : withTiming(to, {
            duration: shutMs,
            easing: Easing.out(Easing.cubic),
          }),
    );
  }, [fills, amount, since]);
  return useAnimatedStyle(() => ({ flexGrow: amount.get() }));
}

/** Opens and shuts smoothly, pushing what is under it along. Nothing moves when it first shows. */
export function Collapsible({ open, keeps, fills, children }: SnapProps) {
  const [goal, setGoal] = useState(open);
  const [isMoving, setIsMoving] = useState(false);
  if (goal !== open) {
    setGoal(open);
    setIsMoving(!isMotionReduced());
  }
  /** 0 when shut, 1 when open, and a little more on the way there. */
  const amount = useSharedValue(open ? 1 : 0);
  const height = useSharedValue(0);
  const isFirst = useRef(true);
  /** What is inside has been drawn, so it can be seen moving. */
  const isDrawn = useRef(false);
  const onDrawn = useRef<() => void>(undefined);
  // Always the same one, or every new drawing would count as taken away.
  const watch = useCallback((view: unknown) => {
    if (!view) isDrawn.current = false;
  }, []);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    if (isMotionReduced()) {
      amount.set(open ? 1 : 0);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      onDrawn.current = undefined;
      amount.set(open ? 1 : 0);
      setIsMoving(false);
    };
    const start = () => {
      onDrawn.current = undefined;
      clearTimeout(timer);
      amount.set(
        open
          ? withSpring(1, opening.spring)
          : withTiming(0, { duration: shutMs, easing: Easing.out(Easing.cubic) }),
      );
      // Not left to the movement, which iOS may cut short.
      timer = setTimeout(end, open ? opening.ends : shutMs);
    };
    if (!open || isDrawn.current) start();
    else {
      // A shelf of covers takes a moment to draw, and the movement would be half over by then.
      onDrawn.current = start;
      timer = setTimeout(end, longestDraw);
    }
    return () => {
      onDrawn.current = undefined;
      clearTimeout(timer);
    };
  }, [open, amount]);
  const frame = useAnimatedStyle(() => {
    if (!isMoving) return { height: open ? 'auto' : 0 };
    const at = amount.get();
    return {
      height: Math.max(
        0,
        at <= 1 ? at * height.get() : height.get() + Math.min(mostPast, (at - 1) * height.get()),
      ),
    };
  });
  const inside = useAnimatedStyle(() => {
    const at = isMoving ? Math.min(1, amount.get()) : 1;
    return { opacity: at, transform: [{ translateY: (at - 1) * 14 }] };
  });
  const reaches = fills && open && !isMoving && { flexGrow: 1 };
  if (!open && !isMoving && !keeps) return null;
  return (
    <Moving.View style={[(isMoving || !open) && { overflow: 'hidden' }, reaches, frame]}>
      <Moving.View
        ref={watch}
        onLayout={({ nativeEvent }) => {
          height.set(nativeEvent.layout.height);
          isDrawn.current = true;
          onDrawn.current?.();
        }}
        style={[reaches, inside]}>
        {children}
      </Moving.View>
    </Moving.View>
  );
}

/** Something that shows up over the page: it springs into its place. */
export function SpringIn({
  from,
  style,
  children,
}: {
  from: 'small' | 'below';
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const [start] = useState(() => (isMotionReduced() ? 1 : 0));
  const there = useAnimatedNumber(start);
  useEffect(() => {
    if (start === 1) return;
    const spring = Animated.spring(there, {
      toValue: 1,
      stiffness: 420,
      damping: 26,
      mass: 1,
      useNativeDriver: true,
    });
    spring.start();
    return () => spring.stop();
  }, [start, there]);
  const move =
    from === 'small'
      ? { scale: there.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }
      : { translateY: there.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) };
  return <Animated.View style={[style, { transform: [move] }]}>{children}</Animated.View>;
}

/** A box over the keys gets its size as they arrive, and its page then scrolls to it. This is after both. */
const settleMs = 300;
/** For a keyboard that never says it has arrived, such as one on a desk. */
const noKeysMs = 700;

/**
 * Something that comes with the keyboard. It slides up from under the bottom edge of its place, and only
 * once the page has stopped changing size. Before that it would be carried along and seem to fall.
 */
export function RiseWithKeyboard({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const there = useAnimatedNumber(0);
  // More than any button, until its place is measured.
  const [height, setHeight] = useState(300);
  useEffect(() => {
    const rise = () =>
      Animated.timing(there, {
        toValue: 1,
        duration: isMotionReduced() ? 0 : 180,
        easing: Ease.out(Ease.cubic),
        useNativeDriver: true,
      }).start();
    let timer = setTimeout(rise, Keyboard.isVisible() ? settleMs : noKeysMs);
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      clearTimeout(timer);
      timer = setTimeout(rise, settleMs);
    });
    return () => {
      clearTimeout(timer);
      shown.remove();
      there.stopAnimation();
    };
  }, [there]);
  const translateY = there.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  return (
    <View
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[style, { overflow: 'hidden' }]}>
      <Animated.View style={{ flexGrow: 1, transform: [{ translateY }] }}>{children}</Animated.View>
    </View>
  );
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

/**
 * For something that came up over the page: pulled down far or fast enough, it goes. `moveTo` puts it that far
 * down while the finger moves, and `back` returns it. Buttons and anything that is dragged inside it go first.
 */
export function usePullDown(moveTo: (down: number) => void, back: () => void, onGone: () => void) {
  const latest = useRef({ moveTo, back, onGone });
  useEffect(() => {
    latest.current = { moveTo, back, onGone };
  });
  const [handlers] = useState(
    // eslint-disable-next-line react-hooks/refs -- only read once a finger moves
    () =>
      PanResponder.create({
        // A finger between the buttons is nobody's. iOS doesn't hand that over later, so it is taken at once.
        onStartShouldSetPanResponder: () => true,
        // One on a button is that button's until it moves.
        onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 8 && dy > Math.abs(dx),
        onPanResponderMove: (_, { dy }) => latest.current.moveTo(Math.max(0, dy)),
        onPanResponderRelease: (_, { dy, vy }) => {
          const { distance, speed } = swipeAway;
          if (dy > 8 && vy > -speed && (dy > distance || vy > speed)) latest.current.onGone();
          else latest.current.back();
        },
        onPanResponderTerminate: () => latest.current.back(),
      }).panHandlers,
  );
  return handlers;
}

/** Longer than any save takes. */
const saveTakes = 1000;

/**
 * Shows a tick as soon as it is tapped, while the save is still going. The saved value takes over
 * when it comes, or when the save failed and it never does.
 */
export function useOptimisticTick(saved: boolean): [boolean, () => void] {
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
export function useJustFinished(items: { id: string; doneAt: string | null }[]): string[] {
  const [before, setBefore] = useState(items);
  const [staying, setStaying] = useState<string[]>([]);
  if (before !== items) {
    setBefore(items);
    const finished = items.filter(
      ({ id, doneAt }) => doneAt && before.some((old) => old.id === id && !old.doneAt),
    );
    if (finished.length > 0 && !isMotionReduced()) setStaying(finished.map(({ id }) => id));
  }
  useEffect(() => {
    if (staying.length === 0) return;
    const timer = setTimeout(() => setStaying([]), staysMs);
    return () => clearTimeout(timer);
  }, [staying]);
  return staying;
}

type RoomProps = PropsWithChildren<{
  /** Something is dragged here. When that ends, everything is in its real place at once. */
  isOn: boolean;
  /** How far it moves out of the way. */
  by?: Shift;
  /** The held one itself, which goes with the finger. */
  follows?: Animated.ValueXY;
  style?: StyleProp<ViewStyle>;
}>;

/** Slides aside for what is dragged, as on the Home Screen. */
export function SlideAside({ isOn, by, follows, style, children }: RoomProps) {
  const [moved] = useState(() => new Animated.ValueXY());
  const { x, y } = by ?? { x: 0, y: 0 };
  // Before the screen is drawn, or what was dropped would show in the old gap first.
  useLayoutEffect(() => {
    if (follows) {
      // The only way to ask where it is by now. It isn't moving by itself yet.
      follows.stopAnimation((at) => moved.setValue(at));
      const listener = follows.addListener((to) => moved.setValue(to));
      return () => follows.removeListener(listener);
    }
    if (!isOn || isMotionReduced()) return moved.setValue({ x: isOn ? x : 0, y: isOn ? y : 0 });
    Animated.spring(moved, {
      toValue: { x, y },
      stiffness: 380,
      damping: 32,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [isOn, x, y, moved, follows]);
  return (
    // The transform always stays, and is always this one value. Once iOS has moved a view, it no longer
    // listens when a style drops it or takes another value, and the view would be stuck where it was last.
    <Animated.View style={[style, { transform: moved.getTranslateTransform() }]}>{children}</Animated.View>
  );
}
