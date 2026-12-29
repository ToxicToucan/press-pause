/** Works out the squares of a backdrop. */

import { coverHeight, coverWidth, scenes, type SceneName, type Shade } from './cover-scenes';

/** Points per cell. Coarser than a cover, so the backdrop stays behind everything. */
const cellSize = 4;

/** How bright each shade of a cover is, from 0 to 1. The silhouette becomes the plain page. */
const brightness = [0.36, 0.68, 1, 0];

/** How much of the theme's accent is in each level. Level 0 is the page's own background. */
const accentAt = [0, 0.1, 0.2, 0.32];

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const covers = (amount: number, x: number, y: number) => amount * 16 > bayer[(y & 3) * 4 + (x & 3)] + 0.5;

export type BackdropArt = {
  columns: number;
  rows: number;
  /** Lines to draw with `stroke` and a strokeWidth of 1.08, in backdropShades(...)[level]. */
  layers: { level: number; path: string }[];
};

/** The page background and three steps from it toward the accent. */
export function backdropShades(background: string, accent: string): string[] {
  const part = (color: string, i: number) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  return accentAt.map((amount) => {
    const mixed = [0, 1, 2].map((i) =>
      Math.round(part(background, i) + (part(accent, i) - part(background, i)) * amount),
    );
    return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  });
}

const softened = new Map<string, number[][]>();

/** A cover's brightness, blurred across and then down. */
function soften(scene: SceneName) {
  let result = softened.get(scene);
  if (result) return result;
  const cells = Array.from({ length: coverHeight }, () => new Array<number>(coverWidth).fill(0));
  const draw = scenes[scene];
  for (let y = 0; y < coverHeight; y++) {
    for (let x = 0; x < coverWidth; x++) {
      let shade: Shade = 0;
      draw(x, y, {
        put: (value) => (shade = value),
        dither: (amount, low, high) => (shade = covers(amount, x, y) ? high : low),
      });
      cells[y][x] = brightness[shade];
    }
  }
  const weights = [-3, -2, -1, 0, 1, 2, 3].map((step) => ({ step, weight: Math.exp((-step * step) / 2) }));
  const total = weights.reduce((sum, { weight }) => sum + weight, 0);
  const within = (value: number, size: number) => Math.min(size - 1, Math.max(0, value));
  const across = cells.map((row) =>
    row.map(
      (_, x) =>
        weights.reduce((sum, { step, weight }) => sum + weight * row[within(x + step, coverWidth)], 0) /
        total,
    ),
  );
  result = across.map((row, y) =>
    row.map(
      (_, x) =>
        weights.reduce(
          (sum, { step, weight }) => sum + weight * across[within(y + step, coverHeight)][x],
          0,
        ) / total,
    ),
  );
  if (softened.size > 3) softened.clear();
  softened.set(scene, result);
  return result;
}

/** A cover blurred to fill the page, in shades of one theme color. */
export function backdropArt(
  scene: SceneName,
  width: number,
  height: number,
  {
    mirrored = false,
    fadeIn = 0,
  }: { mirrored?: boolean; /** Points it takes to appear, from the top. */ fadeIn?: number } = {},
): BackdropArt {
  // Big screens get larger cells, so the drawing never grows past about 20,000 cells.
  const cell = Math.max(cellSize, Math.sqrt((width * height) / 20000));
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const picture = soften(scene);
  const scale = Math.max(columns / coverWidth, rows / coverHeight);
  const left = (coverWidth - columns / scale) / 2;
  const top = (coverHeight - rows / scale) / 2;

  /** Blends the four nearest cells, or the edges of the cover would show as steps. */
  const lightAt = (x: number, y: number) => {
    const across = Math.min(coverWidth - 1.001, Math.max(0, left + (x + 0.5) / scale - 0.5));
    const down = Math.min(coverHeight - 1.001, Math.max(0, top + (y + 0.5) / scale - 0.5));
    const column = Math.floor(across);
    const row = Math.floor(down);
    const right = across - column;
    const below = down - row;
    const [upper, lower] = [picture[row], picture[row + 1]];
    return (
      (upper[column] * (1 - right) + upper[column + 1] * right) * (1 - below) +
      (lower[column] * (1 - right) + lower[column + 1] * right) * below
    );
  };

  const paths = ['', '', '', ''];
  const ends = [0, 0, 0, 0];
  const drawnRow = [-1, -1, -1, -1];
  for (let y = 0; y < rows; y++) {
    const strength = fadeIn ? Math.min(1, (y * cell) / fadeIn) : 1;
    let start = 0;
    let level = -1;
    for (let x = 0; x <= columns; x++) {
      let next = -1;
      if (x < columns) {
        const light = lightAt(mirrored ? columns - 1 - x : x, y) * strength * 3;
        const low = Math.min(2, Math.floor(light));
        next = covers(light - low, x, y) ? low + 1 : low;
      }
      if (next === level) continue;
      if (level > 0) {
        paths[level] +=
          drawnRow[level] === y
            ? `m${start - ends[level]} 0h${x - start}`
            : `M${start} ${y + 0.5}h${x - start}`;
        drawnRow[level] = y;
        ends[level] = x;
      }
      start = x;
      level = next;
    }
  }
  return {
    columns,
    rows,
    layers: [1, 2, 3].map((level) => ({ level, path: paths[level] })).filter(({ path }) => path),
  };
}

/**
 * Cells of plain page over the top of a photo backdrop, so it starts as softly as
 * pixel art does with `fadeIn`. Draw with `stroke` in the background color.
 */
export function backdropFade(width: number, fadeIn: number): { columns: number; rows: number; path: string } {
  const columns = Math.ceil(width / cellSize);
  const rows = Math.ceil(fadeIn / cellSize);
  let path = '';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const start = x;
      while (x < columns && covers(1.05 - y / rows, x, y)) x++;
      if (x > start) path += `M${start} ${y + 0.5}h${x - start}`;
    }
  }
  return { columns, rows, path };
}
