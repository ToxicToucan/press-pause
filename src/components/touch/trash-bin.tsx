/** The bin that peeks out while something is dragged. Off unless the player turns it on. */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Listeners } from '@/domain/basics/listeners';
import { buzz, isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';
import { AppText } from '@/components/ui/app-text';
import { rectOf } from '@/components/ui/rect';
import { useHideMessage } from '@/components/ui/undo';

import { useAnimatedNumber } from './motion';

type Point = { x: number; y: number };

/** What the bin does with the thing that is dragged. `label` is one or two words, such as "Delete". */
export type Binning = { label: string; onDrop: () => void };

type State = {
  shown: Binning | null;
  /** The finger is close. The bin comes up and opens, and what is dragged gets smaller. */
  isNear: boolean;
  isOver: boolean;
};

const closed: State = { shown: null, isNear: false, isOver: false };
/** How far the finger is from the middle of the bin, in points. */
const reach = { near: 160, over: 62 };

/** Off unless the player turns it on, because it is easy to drop something in it by accident. */
let isBinOn = false;
export const turnBin = (isOn: boolean) => {
  isBinOn = isOn;
};

/** Keeps the switch up to date. Used once, around the whole app. */
export function useBinSwitch(isOn: boolean | undefined) {
  useEffect(() => turnBin(isOn ?? false), [isOn]);
}

/**
 * The trash bin of one page. Call `follow` each time the finger moves with something, and `drop` when it
 * lets go. Both say whether it is over the bin. `close` when the touch is lost. Whatever goes in needs an
 * Undo, and a button that does the same, because VoiceOver can't drag.
 */
export class Bin {
  state = closed;
  /** From 0 far away to 1 right over it, for the lid. */
  readonly lid = new Animated.Value(0);
  /** Something went in last time, so it swallows as it goes. */
  swallows = false;
  private target: ViewInstance | null = null;
  private listeners = new Listeners();
  /** Something picked up right beside the bin has to leave it first, or a small move would throw it away. */
  private isReady = false;
  /** Where the finger was first, because the bin is only drawn after that. */
  private from: Point = { x: 0, y: 0 };

  subscribe = this.listeners.add;
  get = () => this.state;
  /** The room in the corner that counts as the bin. */
  setTarget = (view: ViewInstance | null) => {
    this.target = view;
  };
  /** In the window. */
  middle(): Point | null {
    const rect = rectOf(this.target);
    return rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }
  private set(next: State) {
    this.state = next;
    this.listeners.tell();
  }

  /** Shows the bin for as long as `what` isn't null. With the switch off it never shows and takes nothing. */
  follow(finger: Point, what: Binning | null): boolean {
    if (!what || !isBinOn) {
      this.close();
      return false;
    }
    if (!this.state.shown) {
      this.isReady = false;
      this.from = finger;
      this.swallows = false;
      this.set({ shown: what, isNear: false, isOver: false });
    }
    const middle = this.middle();
    const farFrom = ({ x, y }: Point) => (middle ? Math.hypot(x - middle.x, y - middle.y) : Infinity);
    const far = farFrom(finger);
    if (middle && Math.max(far, farFrom(this.from)) > reach.over + 30) this.isReady = true;
    const isOver = this.isReady && far < reach.over;
    const isNear = this.isReady && far < reach.near;
    this.lid.setValue(isNear ? Math.min(1, (reach.near - far) / (reach.near - reach.over)) : 0);
    if (isOver !== this.state.isOver || isNear !== this.state.isNear) {
      if (isOver && !this.state.isOver) buzz('hold');
      this.set({ ...this.state, isNear, isOver });
    }
    return isOver;
  }
  /** The finger let go. True when it went in the bin, which has then done its work. */
  drop(): boolean {
    const { shown, isOver } = this.state;
    this.swallows = shown !== null && isOver;
    this.close();
    if (!shown || !isOver) return false;
    buzz('tick');
    play('toss');
    shown.onDrop();
    return true;
  }
  close = () => {
    if (this.state.shown) this.set(closed);
  };
}

export const useBin = () => useState(() => new Bin())[0];

/** The corner that counts, and the drawing that stands in it. */
const corner = 68;
const size = { width: 84, height: 102 };
/** Long enough to swallow, and to sink out of sight. */
const leaveMs = 420;

/**
 * Draws the bin while something is dragged. Only a tilted corner of it peeks up from the bottom left, and
 * it comes up and opens once something is close. Put it last in a view as large as the page.
 */
export function TrashBin({ bin }: { bin: Bin }) {
  const shown = useSyncExternalStore(bin.subscribe, () => bin.get().shown);
  const [last, setLast] = useState(shown);
  if (shown && shown !== last) setLast(shown);
  useEffect(() => bin.close, [bin]);
  useHideMessage(shown !== null);
  useEffect(() => {
    if (shown || !last) return;
    const timer = setTimeout(() => setLast(null), isMotionReduced() ? 0 : leaveMs);
    return () => clearTimeout(timer);
  }, [shown, last]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      style={[StyleSheet.absoluteFill, styles.page]}>
      {last && <OpenBin bin={bin} label={last.label} isLeaving={!shown} />}
    </View>
  );
}

const ink = '#141210';

/**
 * The bin while something is dragged. It peeks up, comes closer with the finger, and gulps when something
 * falls in.
 */
function OpenBin({ bin, label, isLeaving }: { bin: Bin; label: string; isLeaving: boolean }) {
  const themed = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const isOver = useSyncExternalStore(bin.subscribe, () => bin.get().isOver);
  const isNear = useSyncExternalStore(bin.subscribe, () => bin.get().isNear);
  /** 0 under the edge, 1 peeking, 2 close to, 3 with something over it. */
  const up = useAnimatedNumber(0);
  const gulp = useAnimatedNumber(0);
  const goal = isLeaving ? 0 : isOver ? 3 : isNear ? 2 : 1;
  useEffect(() => {
    if (isMotionReduced()) return up.setValue(goal);
    const rise = Animated.spring(up, {
      toValue: goal,
      stiffness: 300,
      damping: 19,
      mass: 1,
      useNativeDriver: true,
    });
    if (goal > 0 || !bin.swallows) {
      rise.start();
      return;
    }
    Animated.sequence([
      // Until what was let go has fallen in.
      Animated.delay(200),
      Animated.timing(gulp, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.spring(gulp, { toValue: 0, stiffness: 420, damping: 13, mass: 1, useNativeDriver: true }),
    ]).start();
    const timer = setTimeout(() => rise.start(), 300);
    return () => clearTimeout(timer);
  }, [bin, goal, up, gulp]);
  const at = (outputRange: number[]) => up.interpolate({ inputRange: [0, 1, 2, 3], outputRange });
  const degrees = (value: Animated.AnimatedInterpolation<number>) =>
    value.interpolate({ inputRange: [-180, 180], outputRange: ['-180deg', '180deg'] });
  const can = isOver ? colors.danger : '#8b8f94';
  return (
    <View
      style={{
        position: 'absolute',
        left: insets.left,
        bottom: 0,
        width: corner,
        height: corner,
      }}>
      <View
        testID={isLeaving ? undefined : 'trash-bin'}
        // Stays where it is while the drawing moves.
        ref={(view) => bin.setTarget(view)}
        collapsable={false}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          styles.bin,
          size,
          {
            transform: [
              { translateX: at([-30, -20, -5, 0]) },
              { translateY: at([124, 46, 15, 4]) },
              { rotate: degrees(at([0, 20, 14, 9])) },
              { scaleX: gulp.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) },
              { scaleY: gulp.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) },
            ],
          },
        ]}>
        <Svg width="100%" height="100%" viewBox="0 0 46 56" style={StyleSheet.absoluteFill}>
          <Path fill={ink} d="M4 14h38v4h-1v14h-1v14h-1v9H7v-9H6V32H5V18H4z" />
          <Path fill={can} d="M6 16h34v2h-1v14h-1v14h-1v7H9v-7H8V32H7V18H6z" />
          <Path fill="#ffffff" opacity={0.28} d="M8 18h4v14h1v14h1v7h-4v-7H9V32H8z" />
          <Path fill={ink} opacity={0.55} d="M15 21h3v27h-3zM22 21h3v27h-3zM29 21h3v27h-3z" />
        </Svg>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.lid,
            {
              transform: [
                {
                  rotate: degrees(
                    Animated.add(
                      Animated.multiply(bin.lid, -30),
                      up.interpolate({
                        inputRange: [0, 2, 3],
                        outputRange: [0, 0, -24],
                        extrapolateLeft: 'clamp',
                      }),
                    ),
                  ),
                },
              ],
            },
          ]}>
          <Svg width="100%" height="100%" viewBox="0 0 46 56">
            <Path fill={ink} d="M17 2h12v4h13v2h2v7H2V8h2V6h13z" />
            <Path fill={can} d="M19 4h8v2h-8zM5 8h36v2h1v3H4v-3h1z" />
            <Path fill="#ffffff" opacity={0.35} d="M6 8h34v2H6z" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={[
          themed.label,
          isOver && { backgroundColor: colors.danger },
          { opacity: up.interpolate({ inputRange: [1, 2], outputRange: [0, 1], extrapolate: 'clamp' }) },
        ]}>
        <AppText
          variant="small"
          tone={isOver ? 'surface' : 'text'}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}>
          {label}
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // What sinks stays out of sight, also where the page ends above the tabs.
  page: { overflow: 'hidden' },
  bin: { position: 'absolute', left: 0, bottom: 0, transformOrigin: '50% 100%' },
  lid: { transformOrigin: '4px 18px' },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    label: {
      position: 'absolute',
      left: size.width + space.md,
      bottom: space.md,
      minWidth: 70,
      alignItems: 'center',
      paddingHorizontal: space.sm,
      paddingVertical: 4,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
  });
