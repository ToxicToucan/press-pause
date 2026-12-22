/**
 * Draws the pixel scenes used when a game has no box art. Each scene is a grid
 * of palette positions (0 shade, 1 middle, 2 light, 3 silhouette), so the same
 * drawing works in every theme.
 */
export const coverWidth = 56;
export const coverHeight = 75;

export const coverScenes = ['door', 'light', 'peaks', 'trees'] as const;
export type CoverScene = (typeof coverScenes)[number];

type Shade = 0 | 1 | 2 | 3;
/** Later calls for the same cell win. `dither` mixes two shades, 0 is all `a` and 1 is all `b`. */
type Pen = {
  put: (shade: Shade) => void;
  dither: (amount: number, a: Shade, b: Shade) => void;
};

const W = coverWidth;
const H = coverHeight;
const { abs, floor, hypot, max, sin } = Math;

// The classic 4 by 4 Bayer matrix.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const ridge = (x: number, base: number, phase: number, frequency: number) =>
  base + sin(x * frequency + phase) * 3 + sin(x * frequency * 2.3 + phase * 2) * 2;

const scenes: Record<CoverScene, (x: number, y: number, pen: Pen) => void> = {
  door(x, y, { put, dither }) {
    const dx = x - W / 2;
    dither(max(0, 1 - hypot(dx, y - H * 0.62) / (H * 0.72)) * 1.15, 0, 1);

    const half = H * 0.13;
    const top = H * 0.42;
    const bottom = H * 0.8;
    const insideArch = (r: number) => abs(dx) < r && y < bottom && (y > top || hypot(dx, y - top) < r);
    if (insideArch(half + 3)) put(3);
    if (insideArch(half)) dither(1.1 - (bottom - y) / (H * 0.75), 1, 2);

    if (y >= bottom) {
      if (abs(dx) < half + (y - bottom) * 1.1) dither(0.85 - (y - bottom) / (H * 0.24), 3, 2);
      else put(3);
    }

    const ceiling =
      H * 0.1 + abs(sin(x * 0.55)) * H * 0.09 + (x % 7 === 0 ? 4 : 0) + max(0, abs(dx) - W * 0.32) * 1.6;
    if (y < ceiling) put(3);
    const floorLine = H * 0.93 - max(0, abs(dx) - W * 0.3) * 1.5 - abs(sin(x * 0.8)) * 3;
    if (y > floorLine && abs(dx) > W * 0.24) put(3);
  },

  light(x, y, { put, dither }) {
    const horizon = H * 0.66;
    const lampX = Math.round(W * 0.34);
    const lampY = H * 0.27;
    const fromLamp = abs(x - lampX);

    if (y < horizon) {
      dither((y / H) * 0.95, 0, 1);
      const slope = (y - lampY) / (x - lampX);
      if (x > lampX + 2 && slope > -0.05 && slope < 0.32) dither(0.95 - ((x - lampX) / W) * 0.8, 1, 2);
    } else {
      dither(0.8 - (y - horizon) / (H * 0.4), 0, 1);
      if ((y - floor(horizon)) % 3 === 0 && sin(x * 0.9 + y * 2.1) > 0.35 && x > W * 0.42) put(2);
    }

    const tower = 2.5 + (y - lampY) * 0.07;
    if (y > lampY + 3 && y < H * 0.75 && fromLamp < tower) {
      put(floor((y - lampY) / 6) % 2 ? 3 : 2);
      if (x > lampX + tower * 0.3) put(3);
    }
    if (y >= lampY - 2 && y <= lampY + 2 && fromLamp < 3) put(2);
    if (y === Math.round(lampY + 3) && fromLamp < 5) put(3);
    if (y > lampY - 5 && y < lampY - 2 && fromLamp < 4) put(3);

    if (y > H * 0.72 + ((fromLamp + 3) / (W * 0.32)) ** 2 * H * 0.2 + sin(x)) put(3);
  },

  peaks(x, y, { put, dither }) {
    dither((y / H) * 1.25, 0, 1);
    if (hypot(x - W * 0.68, y - H * 0.3) < H * 0.115) put(2);

    const slope = H * 0.36 + abs(x - W * 0.36) * 1.15 + sin(x * 1.3) * 1.5;
    if (y > slope) {
      put(0);
      if (y < slope + 7 + sin(x * 1.9) * 4 && y < H * 0.56) put(2);
      else if (x < W * 0.36) dither(0.35, 0, 1);
      if (y > H * 0.66) dither((y / H - 0.6) * 2.4, 0, 1);
    }
    if (y > ridge(x, H * 0.84, 1, 0.16)) put(3);
  },

  trees(x, y, { put, dither }) {
    dither(1.05 - abs(y / H - 0.62) * 1.7, 0, 1);
    if (hypot(x - W * 0.5, y - H * 0.52) < H * 0.13) put(2);

    const ground = ridge(x, H * 0.78, 2, 0.09);
    if (y > ground) dither(0.45 - (y - ground) / (H * 0.3), 3, 0);

    // Center x, center y and size of each crown.
    for (const [cx, cy, size] of [
      [0.14, 0.34, 0.2],
      [0.88, 0.3, 0.22],
      [0.66, 0.62, 0.075],
      [0.36, 0.63, 0.065],
    ]) {
      const dx = x - W * cx;
      const dy = y - H * cy;
      const crown = H * size + sin(Math.atan2(dy, dx) * 7) * H * size * 0.14;
      if (hypot(dx, dy * 1.1) < crown) {
        put(3);
        const big = size > 0.1;
        if (big && dx * (cx < 0.5 ? 1 : -1) > crown * 0.35) dither(0.4, 3, 1);
        if (big && (x * 7 + y * 13) % 47 === 0) put(2);
      }
      if (abs(dx) < H * size * 0.13 + 0.4 && dy > 0 && y < H * (0.8 + size * 0.5)) put(3);
    }
  },
};

export type CoverArt = {
  /** The most common shade. Paint the whole cover with it first. */
  base: number;
  /** One SVG path for each other shade. */
  layers: { shade: number; path: string }[];
};

function draw(scene: CoverScene): CoverArt {
  const rows: number[][] = [];
  const totals = [0, 0, 0, 0];
  for (let y = 0; y < H; y++) {
    const row: number[] = [];
    for (let x = 0; x < W; x++) {
      let shade: Shade = 0;
      scenes[scene](x, y, {
        put: (value) => {
          shade = value;
        },
        dither: (amount, a, b) => {
          shade = amount * 16 > bayer[(y % 4) * 4 + (x % 4)] + 0.5 ? b : a;
        },
      });
      row.push(shade);
      totals[shade]++;
    }
    rows.push(row);
  }

  const base = totals.indexOf(max(...totals));
  const paths = ['', '', '', ''];
  rows.forEach((row, y) => {
    for (let x = 0; x < W; ) {
      const start = x;
      while (x < W && row[x] === row[start]) x++;
      // Slightly tall rows overlap, which hides hairline gaps between them.
      if (row[start] !== base) paths[row[start]] += `M${start} ${y}h${x - start}v1.08h${start - x}z`;
    }
  });
  return {
    base,
    layers: paths.map((path, shade) => ({ shade, path })).filter((layer) => layer.path),
  };
}

const finished = new Map<CoverScene, CoverArt>();

export function coverArt(scene: CoverScene): CoverArt {
  let art = finished.get(scene);
  if (!art) {
    art = draw(scene);
    finished.set(scene, art);
  }
  return art;
}

/** The same game always gets the same scene, on any phone and in any theme. */
export function coverFor(gameId: string): { scene: CoverScene; colors: CoverScene; mirrored: boolean } {
  let hash = 2166136261;
  for (let i = 0; i < gameId.length; i++) {
    hash = Math.imul(hash ^ gameId.charCodeAt(i), 16777619) >>> 0;
  }
  return {
    scene: coverScenes[(hash >>> 8) % coverScenes.length],
    colors: coverScenes[(hash >>> 16) % coverScenes.length],
    mirrored: (hash >>> 24) % 2 === 1,
  };
}
