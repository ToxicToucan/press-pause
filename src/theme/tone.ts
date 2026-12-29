/** Picks the color of words, by where they stand. */

import type { Theme } from './theme';

type Colors = Theme['colors'];

/**
 * The color of words, which depends on whether they are in a window or on the desktop behind it.
 * Beveled themes have light gray windows on a dark desktop, so what suits one can't be read on the other.
 */
export function toneFor(
  wanted: keyof Colors,
  { inside, bevel }: { inside: boolean; bevel: Theme['bevel'] },
): keyof Colors {
  if (inside) return wanted === 'link' && bevel ? 'accent' : wanted;
  if (wanted === 'text') return 'onBackground';
  if (wanted === 'textMuted') return 'onBackgroundMuted';
  return wanted === 'danger' && bevel ? 'onBackground' : wanted;
}
