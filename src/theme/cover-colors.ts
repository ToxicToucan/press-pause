/**
 * Picks colors from a cover that can still be read: every pair of words and background is checked
 * for contrast.
 */

import type { Palette } from './theme';

/** What a cover says about color. Small enough to save next to the cover it came from. */
export type CoverColors = {
  /** The most common color, or null for a cover that is nearly all gray. */
  base: Tint | null;
  /** The color that stands out against it, or null if the cover has none. */
  accent: Tint | null;
};

/** A hue in degrees and how strong it is, in OKLCH. */
type Tint = { hue: number; chroma: number };
type Lch = Tint & { light: number };

const isTint = (value: unknown): value is Tint | null =>
  value === null ||
  (typeof value === 'object' &&
    [(value as Tint).hue, (value as Tint).chroma].every((part) => Number.isFinite(part)));

/** Reads what was saved with a photo. Null when there is nothing usable. */
export function toCoverColors(saved: string | null): CoverColors | null {
  try {
    const { base, accent } = (JSON.parse(saved ?? 'null') ?? {}) as Partial<CoverColors>;
    return isTint(base) && isTint(accent) ? { base, accent } : null;
  } catch {
    return null;
  }
}

const binCount = 36;
const binWidth = 360 / binCount;

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const fromLinear = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

/**
 * From the red, green and blue of a screen to how light, how strong and which color, in the "OKLab" way of
 * measuring. There, equal steps look equal to the eye, which red, green and blue don't have. The numbers
 * are the fixed ones of that system, not ours to tune.
 */
function toLch(red: number, green: number, blue: number): Lch {
  const [r, g, b] = [toLinear(red), toLinear(green), toLinear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    light: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, y),
    hue: ((Math.atan2(y, a) * 180) / Math.PI + 360) % 360,
  };
}

/**
 * The way back from `toLch`, still in light and not yet in the numbers of a screen. A result outside 0 to 1
 * is a color that no screen can show.
 */
function toRgb({ light, chroma, hue }: Lch) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const y = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (light + 0.3963377774 * a + 0.2158037573 * y) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * y) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * y) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Colors a screen can't show lose strength, never lightness or hue. */
function toHex(color: Lch) {
  let { chroma } = color;
  let rgb = toRgb(color);
  while (chroma > 0 && rgb.some((value) => value < -0.0005 || value > 1.0005)) {
    chroma = Math.max(0, chroma - 0.004);
    rgb = toRgb({ ...color, chroma });
  }
  return `#${rgb
    .map((value) => Math.round(fromLinear(Math.min(1, Math.max(0, value))) * 255))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(one: string, other: string) {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

const fromHex = (hex: string) => {
  const [r, g, b] = channels(hex);
  return toLch(r, g, b);
};

/** How different two colors look. Around 0.1 is easy to tell apart. */
export function difference(one: string, other: string) {
  const [a, b] = [fromHex(one), fromHex(other)].map(({ light, chroma, hue }) => {
    const angle = (hue * Math.PI) / 180;
    return [light, chroma * Math.cos(angle), chroma * Math.sin(angle)];
  });
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const hueGap = (one: number, other: number) => Math.abs(((one - other + 540) % 360) - 180);

/** The hue and strength of the pixels around the peak of a histogram. */
function around(bins: { weight: number; chroma: number }[], peak: number): Tint {
  let [x, y, weight, chroma] = [0, 0, 0, 0];
  for (let step = -2; step <= 2; step++) {
    const index = (peak + step + binCount) % binCount;
    const bin = bins[index];
    const angle = ((index + 0.5) * binWidth * Math.PI) / 180;
    x += Math.cos(angle) * bin.weight;
    y += Math.sin(angle) * bin.weight;
    weight += bin.weight;
    chroma += bin.chroma;
  }
  return { hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, chroma: chroma / weight };
}

/**
 * Finds the most common color on a cover and the one that stands out against
 * it. Takes red, green, blue and alpha bytes, so a small copy of the cover is
 * enough: 48 by 64 works well.
 */
export function readCover(pixels: ArrayLike<number>): CoverColors {
  const bins = Array.from({ length: binCount }, () => ({ weight: 0, chroma: 0 }));
  let total = 0;
  let colored = 0;
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    if (pixels[at + 3] < 128) continue;
    total++;
    const { light, chroma, hue } = toLch(pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255);
    // Nearly black, white and gray pixels have a hue, but nobody sees it.
    if (chroma < 0.035 || light < 0.14 || light > 0.97) continue;
    colored++;
    const bin = bins[Math.floor(hue / binWidth) % binCount];
    bin.weight++;
    bin.chroma += chroma;
  }
  if (total === 0 || colored / total < 0.003) return { base: null, accent: null };

  const near = bins.map((_, index) =>
    [-2, -1, 0, 1, 2].reduce((sum, step) => sum + bins[(index + step + binCount) % binCount].weight, 0),
  );
  const peak = near.indexOf(Math.max(...near));
  const base = around(bins, peak);
  // A splash of color on a gray cover is its accent. The page stays gray.
  if (colored / total < 0.08) return { base: null, accent: base };

  let best: number | null = null;
  let bestScore = 0;
  bins.forEach((bin, index) => {
    const gap = hueGap((index + 0.5) * binWidth, base.hue);
    if (gap < 35 || bin.weight === 0) return;
    // Counting strength lets a small red cape beat a large patch of dull blue.
    const vividness = bin.chroma / bin.weight;
    const share = (bin.chroma * vividness) / total;
    // Colors opposite the main one win over ones that are only a bit different.
    const score = share * (gap / 180) ** 2;
    if (share > 0.00008 && vividness > 0.06 && score > bestScore) [best, bestScore] = [index, score];
  });
  if (best !== null) return { base, accent: around(bins, best) };
  return { base, accent: { hue: (base.hue + 180) % 360, chroma: base.chroma } };
}

/**
 * Four colors for a box with this cover, like those of the built-in drawings: paper, bright, light and
 * dark. They keep the same lightness for every cover, so a pale or a black one is as easy to read.
 */
export function coverShades({ base, accent }: CoverColors, dark: boolean): [string, string, string, string] {
  const hue = base?.hue ?? accent?.hue ?? 0;
  // A gray cover makes a gray box, with its splash of color as the bright one.
  const strength = base ? Math.min(1, Math.max(0.45, base.chroma / 0.11)) : 0;
  const tint = (light: number, chroma: number) => toHex({ light, chroma: chroma * strength, hue });
  const own = accent ?? { hue, chroma: 0 };
  return [
    dark ? tint(0.32, 0.075) : tint(0.42, 0.09),
    toHex({ light: 0.76, chroma: accent ? Math.min(0.15, Math.max(0.08, own.chroma)) : 0, hue: own.hue }),
    tint(0.95, 0.03),
    tint(0.19, 0.03),
  ];
}

/** Moves a color lighter or darker until it is readable on every color behind it. */
function readable(color: Lch, behind: string[], least: number, lighter: boolean) {
  let hex = toHex(color);
  let { light } = color;
  while (behind.some((back) => contrast(hex, back) < least) && light > 0 && light < 1) {
    light = Math.min(1, Math.max(0, light + (lighter ? 0.01 : -0.01)));
    hex = toHex({ ...color, light });
  }
  return hex;
}

/**
 * The player's theme with a cover's colors in it. It stays light or dark, keeps
 * its edges and status colors, and every text color stays readable.
 */
export function coverPalette(theme: Palette, { base, accent }: CoverColors): Palette {
  if (!base && !accent) return theme;
  const { dark } = theme;
  const hue = base?.hue ?? 0;
  // Gray covers get gray pages, and pale covers get pale ones.
  const strength = base ? Math.min(1, Math.max(0.45, base.chroma / 0.11)) : 0;
  const tint = (light: number, chroma: number) => toHex({ light, chroma: chroma * strength, hue });

  const background = dark ? tint(0.2, 0.05) : tint(0.83, 0.055);
  const surface = dark ? tint(0.255, 0.055) : tint(0.955, 0.022);
  const header = dark ? tint(0.32, 0.06) : tint(0.9, 0.035);
  const raised = dark ? header : surface;
  const all = [background, surface, header];
  const text = readable({ light: dark ? 0.94 : 0.25, chroma: 0.02 * strength, hue }, all, 7, dark);
  const muted = (behind: string[], least: number) =>
    readable({ light: dark ? 0.75 : 0.42, chroma: 0.035 * strength, hue }, behind, least, dark);
  const line = readable({ light: dark ? 0.52 : 0.27, chroma: 0.06 * strength, hue }, all, 3.1, dark);
  const panelLine = dark ? tint(0.43, 0.06) : tint(0.55, 0.05);

  const signals = [theme.status.playing.fill, theme.status.favorite.fill];
  const own = accent ?? fromHex(theme.colors.accent);
  // Dark enough for a light page, orange and yellow turn brown. Burnt orange doesn't.
  const start = !dark && own.hue > 45 && own.hue < 110 ? 45 : own.hue;
  const accentAt = (turn: number) =>
    readable(
      {
        light: dark ? 0.76 : 0.55,
        chroma: Math.min(0.17, Math.max(0.1, own.chroma * 1.2)),
        hue: (start + turn + 360) % 360,
      },
      dark ? all : [surface],
      dark ? 5.5 : 4.7,
      dark,
    );
  // The green and yellow around the timer must not look like the buttons.
  const turns = [0, 12, -12, 24, -24, 36, -36, 48, -48, 60, -60];
  const clearest = (turn: number) => Math.min(...signals.map((signal) => difference(accentAt(turn), signal)));
  const turn =
    turns.find((each) => clearest(each) >= 0.1) ??
    turns.reduce((best, each) => (clearest(each) > clearest(best) ? each : best));
  const strong = accentAt(turn);
  const onAccent = readable({ light: dark ? 0.2 : 0.98, chroma: 0.02, hue }, [strong], 4.7, !dark);
  const solid = theme.titleBar === 'solid';
  const keep = (hex: string) => readable(fromHex(hex), [surface, raised], 4.5, dark);

  return {
    ...theme,
    statusBar: dark ? 'light' : 'dark',
    bevel: theme.bevel && {
      light: dark ? tint(0.5, 0.05) : tint(0.99, 0.01),
      dark: dark ? tint(0.12, 0.03) : tint(0.5, 0.05),
    },
    colors: {
      ...theme.colors,
      background,
      surface,
      header,
      tabBar: header,
      surfaceRaised: raised,
      line,
      panelLine,
      shadow: dark ? tint(0.12, 0.03) : line,
      mainLine: line,
      mainStripe: solid || dark ? strong : line,
      mainTitle: solid ? onAccent : dark ? strong : text,
      text,
      textMuted: muted([surface], 5.5),
      onBackground: text,
      onBackgroundMuted: muted([background], 5.5),
      onHeader: text,
      onTabBar: text,
      onSurfaceRaised: text,
      accent: strong,
      onAccent,
      mark: strong,
      done: keep(theme.colors.done),
      selected: text,
      onSelected: background,
      box: dark ? background : tint(0.985, 0.01),
      boxLine: muted([surface], 5.5),
      link: dark ? strong : text,
      danger: keep(theme.colors.danger),
    },
  };
}
