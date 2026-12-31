/** Grows a box over the whole page and back. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { space, useTheme } from '@/theme';
import { maxContentWidth, useScreenInsets } from '@/theme/layout';
import { useKeyboardRoom } from '@/components/writing/above-keyboard';
import { rectOf, type Rect } from '@/components/ui/rect';
import { useStripBack } from '@/components/tabs/strip-back';
import { TrashBin, useBin } from '@/components/touch/trash-bin';
import { usePageBottom } from '@/components/ui/undo';

import { PageScroll } from './page-scroll';

/** The spring slows down long after it looks done, so the page waits for more than its length. */
const growth = { spring: { duration: 380, dampingRatio: 0.82 }, ends: 700 };
const shrinkMs = 260;
/** What is in it is read from the journal first, or it would fill in while it grows. */
const readMs = 50;

type Props<T extends string> = {
  /** Which window fills the page, or null for none. */
  full: T | null;
  /** The place of that window on the page behind, where it grows from and goes back to. */
  viewOf: (id: T) => ViewInstance | null | undefined;
  /** Puts it back in its place. The Back button in the strip does it, before it leaves the page. */
  onBack: () => void;
  /** Shown above the window, such as the buttons of a session. */
  top?: ReactNode;
  children: (id: T) => ReactNode;
};

/**
 * One window over the whole page. The page stays where it is behind it, so nothing has to be read or
 * scrolled back when the window goes back to its place. Hide the page from VoiceOver meanwhile, with
 * `coveredBy`.
 */
export function FullWindow<T extends string>({ full, onBack, ...props }: Props<T>) {
  useStripBack(onBack, full !== null);
  // It is still there on its way back.
  const [shown, setShown] = useState(full);
  if (full !== null && full !== shown) setShown(full);
  useEffect(() => {
    if (full !== null || shown === null) return;
    const timer = setTimeout(() => setShown(null), isMotionReduced() ? 0 : shrinkMs);
    return () => clearTimeout(timer);
  }, [full, shown]);
  if (shown === null) return null;
  return <Growing key={shown} id={shown} isLeaving={full === null} {...props} />;
}

/** For the page behind a full window. */
export const coveredBy = (full: string | null) => ({
  accessibilityElementsHidden: full !== null,
  'aria-hidden': full !== null,
});

/** A box on its way from its place on the page to filling the screen, and back again. */
function Growing<T extends string>({
  id,
  isLeaving,
  viewOf,
  top,
  children,
}: Omit<Props<T>, 'full' | 'onBack'> & { id: T; isLeaving: boolean }) {
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const bottom = usePageBottom();
  const place = useRef<ViewInstance>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const [isHeld, setIsHeld] = useState(false);
  const { room, makeRoom } = useKeyboardRoom();
  const bin = useBin();
  const scroll = useMemo(
    () => ({ scroller, place: () => offset.current, lock: setIsHeld, makeRoom, bin }),
    [makeRoom, bin],
  );
  /** 0 in its place on the page, 1 when it fills it. */
  const amount = useSharedValue(isMotionReduced() ? 1 : 0);
  const from = useSharedValue<Rect | null>(null);
  const to = useSharedValue<Rect | null>(null);
  const [isThere, setIsThere] = useState(false);

  useEffect(() => play(isLeaving ? 'away' : 'page'), [isLeaving]);
  // Growing. It first draws the large one unseen to learn its size, and then moves there from the small
  // one.
  useLayoutEffect(() => {
    const small = rectOf(viewOf(id));
    if (!small || isMotionReduced()) {
      amount.set(1);
      return;
    }
    const start = setTimeout(() => {
      from.set(small);
      to.set(rectOf(place.current));
      amount.set(withSpring(1, growth.spring));
    }, readMs);
    const end = setTimeout(() => setIsThere(true), readMs + growth.ends);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it grows once
  }, []);
  // Leaving goes the same way back.
  useLayoutEffect(() => {
    if (!isLeaving || isMotionReduced()) return;
    const small = rectOf(viewOf(id));
    if (small) from.set(small);
    // It may have been scrolled, or have more in it by now. Halfway there it isn't its own size.
    const large = isThere && rectOf(place.current);
    if (large) to.set(large);
    amount.set(withTiming(0, { duration: shrinkMs, easing: Easing.inOut(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it leaves once
  }, [isLeaving]);

  const isMoving = !isThere || isLeaving;
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(1, amount.get() * 1.6) }));
  const frame = useAnimatedStyle(() => {
    const [small, large, at] = [from.get(), to.get(), amount.get()];
    if (!isMoving || !small || !large) {
      return {
        // Only while it waits to start.
        opacity: at > 0 ? 1 : 0,
        width: '100%',
        height: 'auto',
        transform: [{ translateX: 0 }, { translateY: 0 }],
      };
    }
    const rest = 1 - at;
    return {
      opacity: 1,
      // Its real size, so the letters are never stretched.
      width: small.width + (large.width - small.width) * at,
      height: small.height + (large.height - small.height) * at,
      transform: [{ translateX: (small.x - large.x) * rest }, { translateY: (small.y - large.y) * rest }],
    };
  });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={isLeaving ? 'none' : 'auto'}
      accessibilityElementsHidden={isLeaving}
      aria-hidden={isLeaving}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, shade]} />
      <ScrollView
        ref={scroller}
        scrollEnabled={!isHeld}
        onScroll={({ nativeEvent }) => {
          offset.current = nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
        style={styles.fill}
        contentContainerStyle={styles.grow}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.content,
            {
              paddingTop: insets.top + space.md,
              paddingBottom: bottom + room,
              paddingLeft: space.lg + insets.left,
              paddingRight: space.lg + insets.right,
            },
          ]}>
          {top && <Animated.View style={shade}>{top}</Animated.View>}
          <View ref={place} collapsable={false} style={styles.grow}>
            <Animated.View style={[styles.grow, isMoving && styles.clip, frame]}>
              <PageScroll value={scroll}>{children(id)}</PageScroll>
            </Animated.View>
          </View>
        </View>
      </ScrollView>
      <TrashBin bin={bin} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  // On its way it has the size it is given, whatever is in it.
  clip: { flexGrow: 0, overflow: 'hidden' },
  content: { flexGrow: 1, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: 18 },
});
