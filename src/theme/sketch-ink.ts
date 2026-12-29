/** The colors of a pen. Each ink has one for dark paper and one for light paper. */

import { contrast } from './cover-colors';

const pairs = {
  red: ['#ff7a70', '#c2331b'],
  yellow: ['#ffd166', '#a87800'],
  green: ['#7ddc8c', '#2c7a45'],
  blue: ['#74b9ff', '#1f62b5'],
} as const;

/** What a marker lets through. */
export const markerOpacity = 0.38;

export type InkColors = Record<'text' | keyof typeof pairs, string>;

/** For a sheet in this color, with letters in that one. */
export function inksOn({ box, text }: { box: string; text: string }): InkColors {
  const on = ([light, dark]: readonly [string, string]) =>
    contrast(light, box) > contrast(dark, box) ? light : dark;
  return {
    text,
    red: on(pairs.red),
    yellow: on(pairs.yellow),
    green: on(pairs.green),
    blue: on(pairs.blue),
  };
}

const print = { box: '#ffffff', text: '#1c1c1e' };

/** For files, which are black on white whatever the theme is. */
export const printColors = { paper: print.box, inks: inksOn(print), markerOpacity };
