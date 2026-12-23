import { useVerticalBarEdgeIOS } from 'expo-status-bar';
import { createContext, use } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { space } from './style';

/** Reading gets hard when lines run wider than this. */
const maxReadingWidth = 640;
const maxContentWidth = 1100;
const railWidth = 132;
const minTop = 20;
/** What the clock, signal and battery take at the top of the strip on iPhone Duo. iOS doesn't say. */
const clockHeight = 164;

export type Layout = {
  /**
   * Tabs run down this side instead of along the bottom.
   */
  rail: 'left' | 'right' | null;
  /** The tabs share the strip that holds the clock on iPhone Duo, below it. */
  inClockStrip: boolean;
  /** Room for two panels side by side. */
  twoPane: boolean;
  /** Covers per row. */
  columns: number;
  contentWidth: number;
};

/**
 * Chooses a layout from the space available, never from the device model. An
 * iPhone Duo is about 466 by 678 points folded and 669 by 951 open, and it can
 * change while the app runs.
 */
export function layoutFor(
  window: { width: number; height: number },
  insets: { left: number; right: number } = { left: 0, right: 0 },
  clockStrip: 'left' | 'right' | null = null,
): Layout {
  const wide = window.width >= 600 && window.width > window.height;
  const rail = clockStrip ?? (wide ? 'left' : null);
  const available = window.width - insets.left - insets.right - (rail && !clockStrip ? railWidth : 0);
  const contentWidth = Math.min(available, maxContentWidth) - space.lg * 2;
  return {
    rail,
    inClockStrip: clockStrip !== null,
    twoPane: contentWidth >= 560,
    columns: Math.max(2, Math.floor(contentWidth / 180)),
    contentWidth,
  };
}

export { clockHeight, maxContentWidth, maxReadingWidth, minTop };

/** Accessibility text sizes. Rows with a picture beside words stack at these. */
export const useLargeText = () => useWindowDimensions().fontScale >= 1.6;

export function useLayout(): Layout {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const edge = useVerticalBarEdgeIOS();
  return layoutFor(window, insets, edge && (edge === 'leading' ? 'left' : 'right'));
}

/** How much of the window tabs down the side take, 0 when they run along the bottom. */
export function useRailWidth(): number {
  const { rail, inClockStrip } = useLayout();
  const insets = useSafeAreaInsets();
  return rail ? insets[rail] + (inClockStrip ? 0 : railWidth) : 0;
}

/** Set around the tabs, whose bar already covers one edge of the screen. */
export const TabbedScreen = createContext(false);

/** What a screen still has to keep clear of itself. */
export function useScreenInsets(): EdgeInsets {
  const insets = useSafeAreaInsets();
  const { rail } = useLayout();
  const covered = use(TabbedScreen) ? { [rail ?? 'bottom']: 0 } : {};
  // iPhone Duo reports nothing at the top when the clock moves to the side, but
  // its rounded corners still make a title up there look cut off.
  return { ...insets, top: Math.max(insets.top, minTop), ...covered };
}
