import type { Genre } from '@/domain/game';

/**
 * The pixel scenes used when a game has no box art. A scene answers one question,
 * which of four shades belongs at x, y: 0 shade, 1 middle, 2 light, 3 silhouette.
 * Colors come from the theme, so the same drawing works in all of them.
 */
export const coverWidth = 56;
export const coverHeight = 75;

export type Shade = 0 | 1 | 2 | 3;
/** Later calls for the same cell win. `dither` mixes two shades, 0 is all `a` and 1 is all `b`. */
export type Pen = {
  put: (shade: Shade) => void;
  dither: (amount: number, a: Shade, b: Shade) => void;
};
export type Scene = (x: number, y: number, pen: Pen) => void;

const W = coverWidth;
const H = coverHeight;
const { abs, floor, hypot, max, sin } = Math;

const ridge = (x: number, base: number, phase: number, frequency: number) =>
  base + sin(x * frequency + phase) * 3 + sin(x * frequency * 2.3 + phase * 2) * 2;

/** Names are saved with a game once its picture is picked, so never rename one. */
export const scenes = {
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
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof scenes;

/** Scenes that suit a genre. A genre left out uses every scene. */
export const genreScenes: Partial<Record<Genre, readonly SceneName[]>> = {};
