import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from './theme';

/** Reading gets hard when lines run wider than this. */
const maxReadingWidth = 640;
const maxContentWidth = 1100;
const railWidth = 132;

export type Layout = {
  /** Tabs run down the left side instead of along the bottom. */
  rail: boolean;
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
): Layout {
  const rail = window.width >= 600 && window.width > window.height;
  const available = window.width - insets.left - insets.right - (rail ? railWidth : 0);
  const contentWidth = Math.min(available, maxContentWidth) - space.lg * 2;
  return {
    rail,
    twoPane: contentWidth >= 560,
    columns: Math.max(2, Math.floor(contentWidth / 180)),
    contentWidth,
  };
}

export { maxContentWidth, maxReadingWidth, railWidth };

export function useLayout(): Layout {
  return layoutFor(useWindowDimensions(), useSafeAreaInsets());
}
