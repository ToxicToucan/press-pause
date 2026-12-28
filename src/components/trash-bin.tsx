import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { binLeft } from '@/domain/bin';
import { buzz, isStill } from '@/state/feel';
import { play } from '@/state/sounds';
import { borderWidth, heavyBorder, space, useStyles, useTheme, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { AppText } from './app-text';
import { useMovement } from './feel';
import { rectOf } from './rect';
import { useCovered } from './undo';

type Point = { x: number; y: number };

/** What the bin does with the thing that is dragged. `label` is one or two words, such as "Delete". */
export type Binning = { label: string; onDrop: () => void };

type State = { shown: (Binning & { from: Point }) | null; isOver: boolean };

const closed: State = { shown: null, isOver: false };
/** A finger is wider than the point it gives. */
const slack = 10;

/**
 * The trash bin of one page. Call `follow` each time the finger moves with something, and `drop` when it
 * lets go. Both say whether it is over the bin. `close` when the touch is lost. Whatever goes in needs an
 * Undo, and a button that does the same, because VoiceOver can't drag.
 */
export class Bin {
  state = closed;
  private page: ViewInstance | null = null;
  private target: ViewInstance | null = null;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  get = () => this.state;
  /** The page the bin is on, and the bin itself. */
  setPage = (view: ViewInstance | null) => {
    this.page = view;
  };
  setTarget = (view: ViewInstance | null) => {
    this.target = view;
  };
  measurePage = () => rectOf(this.page);
  private set(next: State) {
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  /** Shows the bin for as long as `what` isn't null. */
  follow(finger: Point, what: Binning | null): boolean {
    if (!what) {
      this.close();
      return false;
    }
    if (!this.state.shown) this.set({ shown: { ...what, from: finger }, isOver: false });
    const rect = rectOf(this.target);
    const isOver =
      rect !== null &&
      finger.x > rect.x - slack &&
      finger.x < rect.x + rect.width + slack &&
      finger.y > rect.y - slack &&
      finger.y < rect.y + rect.height + slack;
    if (isOver !== this.state.isOver) {
      if (isOver) buzz('hold');
      this.set({ ...this.state, isOver });
    }
    return isOver;
  }
  /** The finger let go. True when it went in the bin, which has then done its work. */
  drop(): boolean {
    const { shown, isOver } = this.state;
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

const size = { width: 84, height: 72 };

/**
 * Draws the bin while something is dragged, at the bottom and to the side of the finger. Put it last in a
 * view as large as the page.
 */
export function TrashBin({ bin }: { bin: Bin }) {
  const shown = useSyncExternalStore(bin.subscribe, () => bin.get().shown);
  useEffect(() => bin.close, [bin]);
  return (
    <View
      ref={(view) => bin.setPage(view)}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      style={StyleSheet.absoluteFill}>
      {shown && <OpenBin bin={bin} label={shown.label} from={shown.from} />}
    </View>
  );
}

function OpenBin({ bin, label, from }: { bin: Bin; label: string; from: Point }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const covered = useCovered();
  const isOver = useSyncExternalStore(bin.subscribe, () => bin.get().isOver);
  // The page doesn't move while something on it is dragged.
  const [page] = useState(() => bin.measurePage());
  const scale = useMovement(isStill() ? 1 : 0.6);
  const first = useRef(true);
  useEffect(() => {
    const toValue = isOver ? 1.15 : 1;
    if (isStill()) return scale.setValue(toValue);
    const spring = Animated.spring(scale, {
      toValue,
      stiffness: 340,
      damping: first.current ? 20 : 14,
      mass: 1,
      useNativeDriver: true,
    });
    first.current = false;
    spring.start();
  }, [isOver, scale]);
  const tone = isOver ? 'surface' : 'text';
  return (
    <View
      testID="trash-bin"
      // Stays its own size while the drawing grows.
      ref={(view) => bin.setTarget(view)}
      collapsable={false}
      style={[
        styles.place,
        {
          left: binLeft(from.x - (page?.x ?? 0), { width: page?.width ?? 0, ...sidesOf(insets) }, size.width),
          bottom: insets.bottom + space.md + covered,
        },
      ]}>
      <Animated.View style={[styles.bin, isOver && styles.over, { transform: [{ scale }] }]}>
        <Svg width={28} height={32} viewBox="0 0 14 16">
          <Path
            fill={colors[tone]}
            d="M5 1h4v1h4v2H1V2h4z"
            transform={isOver ? 'rotate(-18 1 4) translate(0 -1)' : undefined}
          />
          <Path
            fill={colors[tone]}
            fillRule="evenodd"
            d="M2 5h10v10h-1v1H3v-1H2zM4 7v7h1V7zM6.5 7v7h1V7zM9 7v7h1V7z"
          />
        </Svg>
        <AppText variant="small" tone={tone} numberOfLines={1} maxFontSizeMultiplier={1.1}>
          {label}
        </AppText>
      </Animated.View>
    </View>
  );
}

const sidesOf = ({ left, right }: { left: number; right: number }) => ({ left, right });

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    place: { position: 'absolute', ...size },
    bin: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
      boxShadow: '0 6px 14px rgba(0, 0, 0, 0.4)',
    },
    over: { backgroundColor: colors.danger, borderColor: colors.danger, borderWidth: heavyBorder },
  });
