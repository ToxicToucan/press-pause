/** Works out the squares of a banner. */

import type { CoverArt } from './cover-art';
import { coverHeight, paintWide, type SceneName, type Shade } from './cover-scenes';

/** Points per cell. Matches the size of the cells in a cover on the game page. */
const cellSize = 3;
/** Where the subject sits across the banner, clear of Back on the left and the timer on the right. */
const subjectAt = 0.37;
/** The middle of a cover, and how far a scene is painted to each side of it. */
const middle = 28;
const reach = 190;

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const covers = (amount: number, x: number, y: number) => amount * 16 > bayer[(y & 3) * 4 + (x & 3)] + 0.5;

/** What goes over a banner, whether it shows pixel art or the player's own photo. */
export type BannerOverlay = {
  columns: number;
  rows: number;
  /** Drawn last, in the page's background color. The picture dissolves into the page. */
  fade: string;
  /** Drawn over the picture in its shade 3, so a light clock stays readable. Empty without `clock`. */
  shadeUnderClock: string;
};

type BannerArt = CoverArt & BannerOverlay;

const painted = new Map<string, Shade[][]>();

function wideScene(scene: SceneName) {
  let rows = painted.get(scene);
  if (!rows) {
    rows = paintWide(scene, middle - reach, middle + reach);
    // One game page shows one banner, so there is no need to keep more than a few.
    if (painted.size > 3) painted.clear();
    painted.set(scene, rows);
  }
  return rows;
}

/**
 * One line for every run of cells that `pick` accepts. Draw it with `stroke` and a
 * strokeWidth of 1.08, not `fill`: that needs a third of the text, and the slight
 * overlap hides hairline gaps between rows.
 */
function trace(columns: number, rows: number, pick: (x: number, y: number) => boolean) {
  let path = '';
  for (let y = 0; y < rows; y++) {
    let end = -1;
    for (let x = 0; x < columns; x++) {
      const start = x;
      while (x < columns && pick(x, y)) x++;
      if (x === start) continue;
      path += end < 0 ? `M${start} ${y + 0.5}h${x - start}` : `m${start - end} 0h${x - start}`;
      end = x;
    }
  }
  return path;
}

// Very wide screens get larger cells instead of running out of picture.
const cellFor = (width: number, height: number) => Math.max(cellSize, width / 290, height / coverHeight);

/**
 * The fade and clock shade for a banner of this many points. `clock` is the height of
 * the clock area the banner runs under, or 0. Use this alone over a photo.
 */
export function bannerOverlay(width: number, height: number, clock = 0): BannerOverlay {
  const cell = cellFor(width, height);
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const clockRows = clock / cell;
  return {
    columns,
    rows,
    fade: trace(columns, rows, (x, y) => covers(((y - rows * 0.5) / (rows * 0.5)) * 1.05, x, y)),
    shadeUnderClock: clock
      ? trace(columns, rows, (x, y) => covers(0.95 - Math.max(0, y - 6) / clockRows, x, y))
      : '',
  };
}

/** The wide version of a cover's scene, for a banner of this many points. */
export function bannerArt(
  scene: SceneName,
  width: number,
  height: number,
  { mirrored = false, clock = 0 }: { mirrored?: boolean; clock?: number } = {},
): BannerArt {
  const overlay = bannerOverlay(width, height, clock);
  const { columns, rows } = overlay;
  const left = Math.round(columns * subjectAt);
  const top = Math.round((coverHeight - rows) * 0.45);
  const picture = wideScene(scene);
  const shadeAt = (x: number, y: number) => {
    const across = mirrored ? left - x : x - left;
    return picture[y + top][across + reach];
  };

  const totals = [0, 0, 0, 0];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) totals[shadeAt(x, y)]++;
  const base = totals.indexOf(Math.max(...totals));

  return {
    ...overlay,
    base,
    totals,
    layers: [0, 1, 2, 3]
      .filter((shade) => shade !== base)
      .map((shade) => ({ shade, path: trace(columns, rows, (x, y) => shadeAt(x, y) === shade) }))
      .filter(({ path }) => path),
  };
}
