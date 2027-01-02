/** How the edges of buttons and windows are drawn, raised or set in. */

import { heavyBorder } from './style';
import type { Theme } from './theme';

/** Border colors for something that stands out (`raised`) or is set in (`sunken`). */
export function edges({ bevel, heavy }: Theme, kind: 'raised' | 'sunken', line: string) {
  if (!bevel) return heavy ? { borderColor: line, borderWidth: heavyBorder } : { borderColor: line };
  const [topLeft, bottomRight] = kind === 'raised' ? [bevel.light, bevel.dark] : [bevel.dark, bevel.light];
  return {
    borderTopColor: topLeft,
    borderLeftColor: topLeft,
    borderBottomColor: bottomRight,
    borderRightColor: bottomRight,
  };
}

/** The edge and hard shadow of a button, in themes that raise them. Small buttons sit closer to it. */
export const keyUp = (theme: Theme, depth: number) => ({
  ...edges(theme, 'raised', theme.keys?.edge ?? theme.colors.line),
  ...(theme.keys && { boxShadow: `${depth}px ${depth}px 0px ${theme.keys.shadow}` }),
});

/** The same button pressed: down on its shadow, in full color. */
export const keyDown = ({ keys }: Theme, depth: number) =>
  keys ? { boxShadow: 'none', opacity: 1, transform: [{ translateX: depth }, { translateY: depth }] } : {};

/**
 * A button that can't be used right now: flat on the page with a dashed edge, and its words stay easy to
 * read. Faint colors looked like a fault, and some themes made them vanish.
 */
export const keyOff = ({ colors }: Theme) => ({
  boxShadow: 'none',
  borderStyle: 'dashed' as const,
  // iOS only draws dashes when all four sides are the same.
  borderTopColor: colors.textMuted,
  borderLeftColor: colors.textMuted,
  borderBottomColor: colors.textMuted,
  borderRightColor: colors.textMuted,
  backgroundColor: colors.surface,
});
