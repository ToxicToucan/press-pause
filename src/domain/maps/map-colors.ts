/** Finds the few main colors in the picture of a map. */

import type { Steps } from '@/domain/basics/work-in-steps';

/** Lightness and two color axes, spaced so that equal steps look about equal. */
export type Tones = {
  width: number;
  height: number;
  planes: [Float32Array, Float32Array, Float32Array];
};
export type Color = [number, number, number];

export const colorDistance = (a: Color, b: Color) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** What a color on the picture stands for: the floors it is part of, a door, or nothing to draw. */
export type ColorTag = number[] | 'door' | 'out';

export type MapColor = {
  tone: Color;
  /** Too little of it to be a room: writing, doors, dots and other marks. */
  isMark: boolean;
};

/** The few colors a map is made of, and which one each pixel is. */
export type Palette = { colors: MapColor[]; labels: Uint8Array };

/** More than this is no longer a choice, but a list. */
const mostColors = 6;
const mostMarks = 3;
/** Shades closer than this are one color. */
const sameColor = 8;
/** Darker than this has no color anyone can see. */
const black = 14;

type Bin = { count: number; sum: Color };

/** The most common colors first, each with what is near it. */
function gather(bins: Iterable<Bin>, near: number): { count: number; tone: Color }[] {
  const found: { count: number; tone: Color }[] = [];
  for (const { count, sum } of [...bins].sort((a, b) => b.count - a.count)) {
    const tone = sum.map((value) => value / count) as Color;
    // Black that compression left a little blue or green is still black.
    const same = found.find(
      (other) => colorDistance(other.tone, tone) < near || (other.tone[0] < black && tone[0] < black),
    );
    if (same) same.count += count;
    else found.push({ count, tone });
  }
  return found.sort((a, b) => b.count - a.count);
}

/** How far a color is from every blend of two others. Blur and compression make such blends. */
function offBlend(color: Color, a: Color, b: Color): number {
  const along = [0, 1, 2].map((p) => b[p] - a[p]);
  const length = along.reduce((sum, value) => sum + value * value, 0) || 1;
  const part = along.reduce((sum, value, p) => sum + value * (color[p] - a[p]), 0) / length;
  const at = Math.min(1, Math.max(0, part));
  return colorDistance(color, a.map((value, p) => value + at * along[p]) as Color);
}

/** Works something out once for each small step of color, because a picture has the same ones over and over. */
function remember(find: (color: Color) => number) {
  const known = new Uint8Array(64 * 64 * 64);
  const part = (value: number) => Math.min(63, Math.max(0, value));
  return (l: number, a: number, b: number) => {
    const [x, y, z] = [part((l / 1.6) | 0), part((a / 2.5 + 32) | 0), part((b / 2.5 + 32) | 0)];
    const key = (x << 12) | (y << 6) | z;
    if (known[key] === 0) known[key] = 1 + find([(x + 0.5) * 1.6, (y - 31.5) * 2.5, (z - 31.5) * 2.5]);
    return known[key] - 1;
  };
}

/** Finds the colors of a map. A blurry picture has thousands of shades, and still only a few of these. */
export function* paletteOf({ width, height, planes }: Tones): Steps<Palette> {
  const [l, a, b] = planes;
  // Counts how often each color is there. Colors that are nearly the same share a bin, or a photo would
  // have thousands. `yield` hands the time back now and then, so the page doesn't freeze.
  const binned = function* (size: number, takes: (i: number) => boolean): Steps<Bin[]> {
    const bins = new Map<number, Bin>();
    for (let y = 0; y < height - 1; y++) {
      yield;
      for (let i = y * width; i < y * width + width - 1; i++) {
        if (!takes(i)) continue;
        const key =
          Math.round(l[i] / size) * 40_000 +
          Math.round(a[i] / size + 100) * 200 +
          Math.round(b[i] / size + 100);
        const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
        if (bin.count++ === 0) bins.set(key, bin);
        bin.sum[0] += l[i];
        bin.sum[1] += a[i];
        bin.sum[2] += b[i];
      }
    }
    return [...bins.values()];
  };
  // How different two dots are.
  const change = (i: number, j: number) =>
    Math.abs(l[i] - l[j]) + Math.abs(a[i] - a[j]) + Math.abs(b[i] - b[j]);
  // Only what is even counts here, so the blur between two colors is none of its own.
  const even = yield* binned(5, (i) => change(i, i + 1) < 4 && change(i, i + width) < 4);
  const all = even.reduce((sum, bin) => sum + bin.count, 0);
  // The main colors are the floors and the background: large and even. A color that lies between two others
  // is probably only their blur, so it has to cover twice as much to count.
  const main: { count: number; tone: Color }[] = [];
  for (const one of gather(even, sameColor)) {
    const isBlend = main.some((from, i) =>
      main.some((to, j) => j > i && offBlend(one.tone, from.tone, to.tone) < 5),
    );
    if (main.length < mostColors && one.count > (isBlend ? 0.012 : 0.006) * all) main.push(one);
  }

  // Marks are small things in a color of their own, such as a door or a chest.
  const isMark = remember((color) => {
    const isApart = main.every(
      ({ tone }, k) =>
        colorDistance(color, tone) > 22 &&
        main.every((other, j) => j <= k || offBlend(color, tone, other.tone) > 12),
    );
    return isApart ? 1 : 0;
  });
  const marks = gather(yield* binned(8, (i) => isMark(l[i], a[i], b[i]) === 1), 24)
    .filter(({ count }) => count > Math.max(40, 0.00012 * width * height))
    .slice(0, mostMarks);

  const colors = [
    ...main.map(({ tone }) => ({ tone, isMark: false })),
    ...marks.map(({ tone }) => ({ tone, isMark: true })),
  ];
  // At last every dot gets the number of the color that is nearest to it.
  const nearest = remember((color) => {
    const far = colors.map(({ tone }) => colorDistance(color, tone));
    return far.indexOf(Math.min(...far));
  });
  const labels = new Uint8Array(width * height);
  for (let i = 0; i < labels.length; i++) {
    if (i % width === 0) yield;
    labels[i] = nearest(l[i], a[i], b[i]);
  }
  return { colors, labels };
}

/** The color as the screen shows it. */
export function toHex([lightness, first, second]: Color): string {
  const [l, a, b] = [lightness / 100, first / 200, second / 200];
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const parts = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
  const byte = (part: number) => {
    const value = part <= 0.0031308 ? 12.92 * part : 1.055 * Math.max(0, part) ** (1 / 2.4) - 0.055;
    return Math.round(255 * Math.min(1, Math.max(0, value)));
  };
  return `#${parts.map((part) => byte(part).toString(16).padStart(2, '0')).join('')}`;
}

const hues: [number, string][] = [
  [10, 'pink'],
  [45, 'red'],
  [80, 'orange'],
  [118, 'yellow'],
  [165, 'green'],
  [215, 'teal'],
  [285, 'blue'],
  [335, 'purple'],
  [361, 'pink'],
];

/** What to call a color, for someone who can't see it. */
export function colorName([lightness, a, b]: Color): string {
  if (lightness < black) return 'black';
  if (Math.hypot(a, b) < 5) return lightness > 93 ? 'white' : `${shade(lightness)}gray`;
  const angle = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return shade(lightness) + hues.find(([end]) => angle < end)![1];
}

const shade = (lightness: number) => (lightness < 42 ? 'dark ' : lightness > 78 ? 'light ' : '');
