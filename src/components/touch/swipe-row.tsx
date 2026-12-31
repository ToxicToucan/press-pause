/**
 * A row that slides under a finger. To the right it does one thing, such as ticking a to-do. To the left it
 * shows a few buttons. Everything in them is also in the menu of the row, so nothing is only a swipe.
 */

import { use, useEffect, useState, type PropsWithChildren } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { PageScroll } from '@/components/page/page-scroll';
import { AppText } from '@/components/ui/app-text';
import { TabGlyph } from '@/components/tabs/tab-box';
import { buzz, isMotionReduced } from '@/state/haptics';
import { space, useTheme } from '@/theme';

/** Lets go here or further to the right, and it is done. */
const doesAt = 72;
/** Each button to the left, and how far it takes to open them. */
const buttonWidth = 74;
const opensAt = 50;
const flick = { distance: 16, speed: 0.4 };
/** From the left edge of the screen a swipe goes back a page. */
const edge = 22;

export type SwipeButton = { label: string; onPress: () => void; isBad?: boolean };
type Props = PropsWithChildren<{
  /** Left out for a row that has nothing to tick. */
  right?: { label: string; onDo: () => void };
  left: SwipeButton[];
}>;

type Shown = { side: 'left' | 'right' | null; isArmed: boolean };

/** Where one row is, and what the finger does with it. */
class Slide {
  /** Only one row is open. */
  private static openOne: Slide | null = null;
  readonly at = new Animated.Value(0);
  /** What counts now, set after each time the row is drawn. */
  on: { room: number; onDo?: () => void; lock?: (on: boolean) => void } = { room: 0 };
  private shown: Shown = { side: null, isArmed: false };
  private from = 0;
  private x = 0;
  private isOpen = false;

  constructor(private readonly show: (shown: Shown) => void) {}

  /**
   * Which side is in sight, and whether letting go now would do it. The row is only drawn again when that
   * changes.
   */
  private set(next: Partial<Shown>) {
    const { side, isArmed } = { ...this.shown, ...next };
    if (side === this.shown.side && isArmed === this.shown.isArmed) return;
    this.shown = { side, isArmed };
    this.show(this.shown);
  }
  /** Lets the row slide to a place, and does something once it is there. */
  private glide(to: number, then?: () => void) {
    this.x = to;
    const end = () => {
      if (to === 0) this.set({ side: null });
      then?.();
    };
    if (isMotionReduced()) {
      this.at.setValue(to);
      return end();
    }
    Animated.timing(this.at, { toValue: to, duration: 150, useNativeDriver: false }).start(({ finished }) =>
      finished ? end() : then?.(),
    );
  }
  now(on: Slide['on']) {
    this.on = on;
  }
  close = () => {
    if (Slide.openOne === this) Slide.openOne = null;
    this.isOpen = false;
    this.glide(0);
  };
  /** Leaves the buttons in sight. Only one row is open at a time, so another one shuts. */
  private open() {
    if (!this.isOpen) buzz('tick');
    this.isOpen = true;
    Slide.openOne = this;
    this.glide(-this.on.room);
  }
  forget = () => {
    if (Slide.openOne === this) Slide.openOne = null;
  };
  /**
   * The finger lifted. Far enough to the right does it at once. To the left it opens or shuts, and a quick
   * flick counts as far.
   */
  private end(vx: number, counts: boolean) {
    this.on.lock?.(false);
    const wasArmed = this.shown.isArmed;
    this.set({ isArmed: false });
    if (counts && wasArmed) {
      this.isOpen = false;
      return this.glide(0, this.on.onDo);
    }
    const opens = !counts
      ? this.from < 0
      : this.from < 0
        ? this.x < -this.on.room + opensAt && vx < flick.speed
        : this.x < -opensAt || (this.x < -flick.distance && vx < -flick.speed);
    if (opens) this.open();
    else this.close();
  }
  /** The row follows the finger. */
  private move(dx: number) {
    const { room, onDo } = this.on;
    let x = this.from + dx;
    // It gets harder where there is nothing more.
    if (x > 0 && !onDo) x = Math.min(26, x * 0.2);
    if (x > 130) x = 130 + (x - 130) * 0.35;
    if (x < -room) x = -room + (x + room) * 0.25;
    this.x = x;
    this.at.setValue(x);
    const isArmed = x > doesAt;
    if (isArmed !== this.shown.isArmed) buzz('tick');
    this.set({ side: x > 0 ? 'right' : 'left', isArmed });
  }
  readonly handlers = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy, moveX }) =>
      // `x0` is only known once the row has the finger.
      moveX - dx >= edge && Math.abs(dx) > 10 && Math.abs(dx) > 2 * Math.abs(dy),
    onPanResponderGrant: () => {
      if (Slide.openOne !== this) Slide.openOne?.close();
      this.on.lock?.(true);
      this.from = this.isOpen ? -this.on.room : 0;
    },
    onPanResponderMove: (_, { dx }) => this.move(dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, { vx }) => this.end(vx, true),
    onPanResponderTerminate: () => this.end(0, false),
  }).panHandlers;
}

/**
 * A row that can be swiped: to the right does one thing, and to the left shows buttons. The same has to be
 * in a menu too, because a swipe can't be seen.
 */
export function SwipeRow({ right, left, children }: Props) {
  const { colors } = useTheme();
  const lock = use(PageScroll)?.lock;
  const [{ side, isArmed }, show] = useState<Shown>({ side: null, isArmed: false });
  const [width, setWidth] = useState(0);
  const [slide] = useState(() => new Slide(show));
  const room = Math.min(buttonWidth * left.length, Math.max(0, width - 44));
  useEffect(() => {
    slide.now({ room, onDo: right?.onDo, lock });
  });
  useEffect(() => slide.forget, [slide]);
  return (
    <View
      {...slide.handlers}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={side && styles.cut}>
      {side === 'right' && right && (
        <View
          pointerEvents="none"
          style={[
            styles.behind,
            styles.does,
            { backgroundColor: isArmed ? colors.accent : colors.surfaceRaised },
          ]}>
          <TabGlyph name="done" color={isArmed ? colors.onAccent : colors.onSurfaceRaised} />
          <AppText variant="control" tone={isArmed ? 'onAccent' : 'onSurfaceRaised'}>
            {right.label}
          </AppText>
        </View>
      )}
      {side === 'left' && (
        <View style={[styles.behind, styles.buttons]}>
          {left.map(({ label, onPress, isBad }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => {
                slide.close();
                onPress();
              }}
              style={({ pressed }) => [
                styles.button,
                {
                  width: room / left.length,
                  borderColor: colors.line,
                  backgroundColor: isBad ? colors.danger : colors.surfaceRaised,
                },
                pressed && styles.pressed,
              ]}>
              <AppText
                variant="control"
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                tone={isBad ? 'surface' : 'onSurfaceRaised'}>
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
      <Animated.View
        style={[side && { backgroundColor: colors.surface }, { transform: [{ translateX: slide.at }] }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  cut: { overflow: 'hidden' },
  behind: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  does: { alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  buttons: { justifyContent: 'flex-end' },
  button: { alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1 },
  pressed: { opacity: 0.6 },
});
