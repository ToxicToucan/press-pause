/**
 * How much room there is and what fits in it: columns, tabs at the side, a library beside a game.
 * It measures space and never asks which phone this is.
 */

import { useVerticalBarEdgeIOS } from 'expo-status-bar';
import { createContext, use } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { space } from './style';

/** Reading gets hard when lines run wider than this. */
const maxReadingWidth = 640;
const maxContentWidth = 1100;
const railWidth = 132;
const listWidth = 240;
const minTop = 20;
/** What the clock, signal and battery take at the top of the strip on a closed iPhone Duo, until iOS says. */
const usualClockHeight = 176;

/** Where the strip is free from. See ClockStripProvider. */
export const ClockHeight = createContext(usualClockHeight);
export const useClockHeight = () => use(ClockHeight);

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

/** A list that takes one side of a page, and the page then uses the rest. */
export type Beside = { side: 'left' | 'right'; width: number };

/** Where the library fits next to a game, or null where the game needs all the room. */
export function besideFor(
  window: { width: number; height: number },
  insets: { left: number; right: number },
  clockStrip: 'left' | 'right' | null,
): Beside | null {
  if (window.height < 500 || window.width - insets.left - insets.right < 800) return null;
  // Across from the clock, whose strip belongs to the game's tabs.
  const side = clockStrip === 'left' ? 'right' : 'left';
  return { side, width: listWidth + insets[side] };
}

/**
 * How something to read shares the page with its controls: `phone` has them above and below, `beside` all on
 * the right, and `alone` has the page to itself until a tap, on a large screen that is held upright.
 */
export function readingRoomFor({ width, height }: { width: number; height: number }) {
  if (width >= 600 && height > width) return 'alone';
  return width >= 700 ? 'beside' : 'phone';
}

/**
 * How Focus Mode uses the page: `one` tab at a time, two `beside` each other, or two `stacked` on a large
 * screen held upright. Two always meet in the middle, which is where an iPhone Duo folds.
 */
export function focusRoomFor({ width, height }: { width: number; height: number }) {
  if (width < 600) return 'one';
  return height > width ? 'stacked' : 'beside';
}

/** Set around a page that has a list beside it. */
export const BesideList = createContext<Beside | null>(null);

export { usualClockHeight, maxContentWidth, maxReadingWidth, minTop };

/** Accessibility text sizes. Rows with a picture beside words stack at these. */
export const useLargeText = () => useWindowDimensions().fontScale >= 1.3;

function useClockStrip() {
  const edge = useVerticalBarEdgeIOS();
  return edge && (edge === 'leading' ? 'left' : 'right');
}

export function useBeside(): Beside | null {
  return besideFor(useWindowDimensions(), useSafeAreaInsets(), useClockStrip());
}

/** The size of the page: the window, less a list beside it. */
export function usePageSize() {
  const { width, height } = useWindowDimensions();
  return { width: width - (use(BesideList)?.width ?? 0), height };
}

/**
 * The layout for the room there is right now. It answers again when the phone turns or an iPhone Duo opens.
 */
export function useLayout(): Layout {
  const page = usePageSize();
  const insets = useSafeAreaInsets();
  const clockStrip = useClockStrip();
  const beside = use(BesideList);
  if (!beside) return layoutFor(page, insets, clockStrip);
  // The list beside this page already keeps clear of the camera on its side.
  const layout = layoutFor(page, { ...insets, [beside.side]: 0 }, clockStrip);
  // Three columns need more room than two before they read well.
  return { ...layout, twoPane: layout.contentWidth >= 680 };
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
  const beside = use(BesideList);
  const covered = {
    ...(use(TabbedScreen) && { [rail ?? 'bottom']: 0 }),
    ...(beside && { [beside.side]: 0 }),
  };
  // iPhone Duo reports nothing at the top when the clock moves to the side, but
  // its rounded corners still make a title up there look cut off.
  return { ...insets, top: Math.max(insets.top, minTop), ...covered };
}
