/** Picks a color for letters that can be read on a background. */

import { contrast } from './cover-colors';

/** What small letters need to be read easily. */
const enough = 4.5;

/** The first color that is easy to read on `back`, or else the one that comes closest. */
export function inkOn(back: string, ...choices: string[]): string {
  const all = [...choices, '#ffffff', '#111111'];
  const best = all.reduce((one, other) => (contrast(other, back) > contrast(one, back) ? other : one));
  return all.find((color) => contrast(color, back) >= enough) ?? best;
}
