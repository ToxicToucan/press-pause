/**
 * Turns the picture of a map into rooms and hallways. It goes in steps: `survey` reads the picture
 * once, `layGrid` finds how large a square is, and `readMap` decides for each square whether it is
 * floor and what it joins. It is long because it has to cope with real pictures, which are blurry,
 * slanted and full of signs. It works on plain numbers, so the tests can run it without a phone.
 */

import { clamp } from '@/domain/basics/clamp';
import type { Size } from '@/domain/pictures/picture';
import type { Steps } from '@/domain/basics/work-in-steps';

import type { Cell, Drawing, Shape } from './drawing';
import type { Spot } from './map';
import {
  colorDistance,
  colorName,
  paletteOf,
  toHex,
  type Color,
  type ColorTag,
  type Palette,
  type Tones,
} from './map-colors';

/** A picture as rows of red, green, blue and alpha. */
export type Pixels = {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
};

/** Where the squares lie on the picture, in its pixels. */
type Lattice = { left: number; top: number; wide: number; tall: number };

type ReadChoices = {
  /** Spots the player tapped, from 0 to 1 across and down, and what each makes of its area. */
  taps?: MapTap[];
  /** What the player says a color is, by its place in the palette. */
  tags?: Record<number, ColorTag>;
  /** Starts with nothing, so that only what is tapped becomes floor. */
  isOnlyTapped?: boolean;
};

/** Without `isFloor` it turns the area into the other thing. */
export type MapTap = Spot & { isFloor?: boolean };

/** One of the map's colors, with what it counts as now. */
export type ReadColor = {
  index: number;
  hex: string;
  name: string;
  tag: ColorTag;
};

export type ReadMap = {
  drawing: Drawing;
  /** Empty when only lines tell what is a room, because no color does then. */
  colors: ReadColor[];
  /** Which squares are floor, row by row. */
  floor: boolean[];
  /** Puts the squares of the drawing where they are on the picture, in its pixels, as an SVG matrix. */
  onPicture: [number, number, number, number, number, number];
  /** The size of the picture that was read. */
  size: Size;
};

/** More squares than this are too small to hit with a finger. */
const mostAcross = 80;
const fewestAcross = 6;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

const curve = Float32Array.from({ length: 256 }, (_, i) => {
  const part = i / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
});

/**
 * Changes every pixel from red, green and blue to lightness and two color axes (Oklab), where equal
 * steps look about equal.
 */
function* toTones({ width, height, data }: Pixels): Steps<Tones> {
  const planes: Tones['planes'] = [
    new Float32Array(width * height),
    new Float32Array(width * height),
    new Float32Array(width * height),
  ];
  for (let i = 0; i < width * height; i++) {
    if (i % width === 0) yield;
    const [r, g, b] = [curve[data[i * 4]], curve[data[i * 4 + 1]], curve[data[i * 4 + 2]]];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    planes[0][i] = 100 * (0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s);
    planes[1][i] = 200 * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s);
    planes[2][i] = 200 * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
  }
  return { width, height, planes };
}

/** A mark where the picture changes across, or down, and how much. */
type Marks = {
  x: Uint16Array;
  y: Uint16Array;
  by: Float32Array;
  count: number;
};

/** The places on straight lines that go down the picture, and on those that go across it. */
function* marksOf({ width, height, planes }: Tones): Steps<[Marks, Marks]> {
  const some = (): Marks => ({
    x: new Uint16Array(width * height),
    y: new Uint16Array(width * height),
    by: new Float32Array(width * height),
    count: 0,
  });
  const [upright, level] = [some(), some()];
  const add = (marks: Marks, x: number, y: number, by: number) => {
    marks.x[marks.count] = x;
    marks.y[marks.count] = y;
    marks.by[marks.count++] = by;
  };
  const step = (i: number, j: number) =>
    Math.min(
      25,
      Math.abs(planes[0][i] - planes[0][j]) +
        Math.abs(planes[1][i] - planes[1][j]) +
        Math.abs(planes[2][i] - planes[2][j]),
    );
  for (let y = 1; y < height - 1; y++) {
    yield;
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const [across, down] = [step(i - 1, i + 1), step(i - width, i + width)];
      // Letters and hatching change both ways. Walls change one way.
      if (across > 3 * down + 3) add(upright, x, y, across - 3 * down);
      if (down > 3 * across + 3) add(level, x, y, down - 3 * across);
    }
  }
  return [upright, level];
}

/** How much changes at each place along one side, when lines lean by `lean` for each pixel. */
function profile(along: Uint16Array, over: Uint16Array, marks: Marks, length: number, lean: number) {
  const sums = new Float32Array(length);
  for (let i = 0; i < marks.count; i++) {
    const at = Math.round(along[i] - lean * over[i]);
    if (at >= 0 && at < length) sums[at] += marks.by[i];
  }
  return sums;
}

const steepest = 0.12;

/** How much a photo's lines lean. Straight lines fall on few columns, and leaning ones on many. */
function* leanOf(along: Uint16Array, over: Uint16Array, marks: Marks, length: number): Steps<number> {
  const sharp = (lean: number) =>
    profile(along, over, marks, length, lean).reduce((sum, value) => sum + value * value, 0);
  const straight = sharp(0);
  let best = { lean: 0, score: straight * 1.15 };
  for (let lean = -steepest; lean <= steepest; lean += 0.004) {
    yield;
    const score = sharp(lean);
    if (score > best.score) best = { lean, score };
  }
  return best.lean;
}

/** The picture with leaning lines made upright and level. */
function* straighten(tones: Tones, right: number, down: number): Steps<Tones> {
  const { width, height } = tones;
  const planes: Float32Array[] = [];
  for (const plane of tones.planes) {
    const next = new Float32Array(width * height);
    planes.push(next);
    for (let y = 0; y < height; y++) {
      yield;
      for (let x = 0; x < width; x++) {
        const fromX = clamp(Math.round(x + right * y), 0, width - 1);
        const fromY = clamp(Math.round(y + down * x), 0, height - 1);
        next[y * width + x] = plane[fromY * width + fromX];
      }
    }
  }
  return { width, height, planes: planes as Tones['planes'] };
}

/** How wide the hallways are, for a map that wasn't drawn on squares. */
function* hallwayOf({ width, height, planes }: Tones): Steps<number> {
  const across = new Uint16Array(width * height);
  const down = new Uint16Array(width * height);
  const fill = function* (
    runs: Uint16Array,
    length: number,
    count: number,
    step: number,
    stride: number,
  ): Steps<void> {
    for (let line = 0; line < count; line++) {
      yield;
      let start = 0;
      for (let i = 1; i <= length; i++) {
        const [here, first] = [line * stride + i * step, line * stride + start * step];
        const isSame = i < length && planes.every((plane) => Math.abs(plane[here] - plane[first]) < 7);
        if (isSame) continue;
        // What runs off the picture is what lies around the map.
        const run = start === 0 || i === length ? 0 : i - start;
        for (let j = start; j < i; j++) runs[line * stride + j * step] = run;
        start = i;
      }
    }
  };
  yield* fill(across, width, height, 1, width);
  yield* fill(down, height, width, width, 1);
  const widths: number[] = [];
  const least = Math.max(width, height) / mostAcross;
  for (let i = 0; i < across.length; i += 7) {
    if (across[i] >= least && down[i] >= least) widths.push(Math.min(across[i], down[i]));
  }
  widths.sort((a, b) => a - b);
  // Large rooms have more pixels, not more say.
  let left = widths.reduce((sum, wide) => sum + 1 / wide, 0) * 0.08;
  for (const wide of widths) {
    left -= 1 / wide;
    if (left <= 0) return wide;
  }
  return Math.max(width, height) / 32;
}

/** How well lines spaced `side` apart explain the edges, from 0 to 1, and where the first one lies. */
function beat(edges: Float32Array, side: number): { score: number; start: number } {
  let [re, im, all] = [0, 0, 0];
  for (let i = 0; i < edges.length; i++) {
    const angle = (2 * Math.PI * (i + 0.5)) / side;
    re += edges[i] * Math.cos(angle);
    im += edges[i] * Math.sin(angle);
    all += edges[i];
  }
  const start = ((Math.atan2(im, re) / (2 * Math.PI)) * side + side) % side;
  return { score: all ? Math.hypot(re, im) / all : 0, start };
}

/**
 * Tries many sizes for a square and scores how well lines that far apart match the edges in the
 * picture.
 */
function* measure(
  edges: Float32Array[],
  low: number,
  high: number,
): Steps<{ side: number; score: number; best: number }> {
  const found: { side: number; score: number }[] = [];
  const longest = Math.max(...edges.map(({ length }) => length));
  const scoreOf = (side: number) => edges.reduce((sum, one) => sum + beat(one, side).score, 0) / edges.length;
  // Fine enough that the last square is still less than a tenth out.
  for (let side = low; side <= high; side += (0.1 * side * side) / longest) {
    yield;
    found.push({ side, score: scoreOf(side) });
  }
  const best = Math.max(...found.map(({ score }) => score));
  // Half a square explains the same lines, so the largest that does well is the real one.
  const last = found.findLastIndex(({ score }) => score >= 0.85 * best);
  let peak = last;
  while (peak > 0 && found[peak - 1].score > found[peak].score) peak--;
  return { ...found[peak], best };
}

const middle = (colors: Color[]) => [0, 1, 2].map((p) => median(colors.map((color) => color[p]))) as Color;

/** The middle color of a patch. */
function patch({ width, height, planes }: Tones, cx: number, cy: number, reach: number): Color {
  const values: [number[], number[], number[]] = [[], [], []];
  const step = Math.max(1, Math.floor(reach / 4));
  for (let y = Math.round(cy - reach); y <= cy + reach; y += step) {
    for (let x = Math.round(cx - reach); x <= cx + reach; x += step) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      for (let p = 0; p < 3; p++) values[p].push(planes[p][y * width + x]);
    }
  }
  return values.map(median) as Color;
}

type Side = 'right' | 'down';
const sides: Side[] = ['right', 'down'];

/** Whether a line has one opening, with a good piece of line on both sides of it. */
function gapIn(samples: number[]): boolean {
  const most = Math.max(...samples);
  if (most < 20) return false;
  const line = samples.map((ink) => (ink > most * 0.5 ? '#' : ink < most * 0.12 ? ' ' : '.')).join('');
  return /^#[#.]* {2,5}[#.]*#$/.test(line);
}

/** The squares of a picture: what color each one is, and how much ink lies between two of them. */
class Squares {
  readonly across: number;
  readonly down: number;
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  readonly tall: number;
  readonly colors: Color[] = [];
  readonly ink: Record<Side, number[]> = { right: [], down: [] };
  readonly gaps: Record<Side, boolean[]> = { right: [], down: [] };
  /** Which main color of the palette each square has, under any writing. */
  readonly kinds: number[] = [];
  /** The mark that covers most of a square, or -1. */
  readonly marks: number[] = [];

  constructor(tones: Tones, lattice: Lattice) {
    [this.wide, this.tall] = [lattice.wide, lattice.tall];
    // A strip at the edge that is less than a third of a square holds nothing.
    const first = (start: number, side: number) => (start > side / 3 ? start - side : start);
    this.left = first(lattice.left, this.wide);
    this.top = first(lattice.top, this.tall);
    this.across = Math.max(1, Math.round((tones.width - this.left) / this.wide));
    this.down = Math.max(1, Math.round((tones.height - this.top) / this.tall));
  }

  /** Reads the colors and the lines. */
  *read(tones: Tones, palette: Palette): Steps<this> {
    yield* this.sort(tones, palette);
    // Each square of the map gets the color that covers most of it, by counting its dots.
    for (let y = 0; y < this.down; y++) {
      yield;
      for (let x = 0; x < this.across; x++) {
        const color = patch(
          tones,
          clamp(this.left + (x + 0.5) * this.wide, 0, tones.width - 1),
          clamp(this.top + (y + 0.5) * this.tall, 0, tones.height - 1),
          Math.min(this.wide, this.tall) * 0.3,
        );
        this.colors.push(color);
      }
    }
    for (let y = 0; y < this.down; y++) {
      yield;
      for (let x = 0; x < this.across; x++) {
        for (const side of sides) {
          const samples = this.inkAt(tones, x, y, side);
          this.ink[side].push(median(samples));
          this.gaps[side].push(gapIn(samples));
        }
      }
    }
    return this;
  }

  /** Finds the color of each square. A square full of writing gets the one beside it. */
  private *sort({ width, height }: Tones, { colors, labels }: Palette): Steps<void> {
    for (let y = 0; y < this.down; y++) {
      yield;
      for (let x = 0; x < this.across; x++) {
        const counts = colors.map(() => 0);
        // The middle of the square counts more than its edges.
        for (const [reach, weight] of [
          [0.3, 8],
          [0.5, 1],
        ]) {
          const [cx, cy] = [this.left + (x + 0.5) * this.wide, this.top + (y + 0.5) * this.tall];
          const [dx, dy] = [reach * this.wide, reach * this.tall];
          for (let py = Math.max(0, Math.ceil(cy - dy)); py < Math.min(height, cy + dy); py++) {
            for (let px = Math.max(0, Math.ceil(cx - dx)); px < Math.min(width, cx + dx); px++) {
              counts[labels[py * width + px]] += weight;
            }
          }
        }
        const all = counts.reduce((sum, count) => sum + count, 0);
        // The color with the most dots, or -1 when none covers enough.
        const most = (isMark: boolean) =>
          counts.reduce(
            (best, count, k) =>
              colors[k].isMark === isMark && count > (counts[best] ?? 0.05 * all) ? k : best,
            -1,
          );
        const mark = most(true);
        this.kinds.push(most(false));
        this.marks.push(mark >= 0 && counts[mark] > 0.5 * all ? mark : -1);
      }
    }
    // Squares without a color, such as those under a word, take the one of a neighbor. That goes in rounds,
    // from the edge of the hole inward, until none is left or nothing more can be filled.
    let bare = this.kinds.flatMap((kind, i) => (kind < 0 ? [i] : []));
    while (bare.length > 0) {
      yield;
      const found = bare.map((i) => {
        const [x, y] = [i % this.across, Math.floor(i / this.across)];
        const near = around
          .filter(([dx, dy]) => x + dx >= 0 && x + dx < this.across && y + dy >= 0 && y + dy < this.down)
          .map(([dx, dy]) => this.kinds[this.at(x + dx, y + dy)])
          .filter((kind) => kind >= 0);
        return [i, near[0] ?? -1];
      });
      if (found.every(([, kind]) => kind < 0)) break;
      for (const [i, kind] of found) this.kinds[i] = kind;
      bare = bare.filter((i) => this.kinds[i] < 0);
    }
  }

  at = (x: number, y: number) => y * this.across + x;

  /** The square at a pixel. */
  cellAt({ x, y }: Spot): Cell | null {
    const cell: Cell = [Math.floor((x - this.left) / this.wide), Math.floor((y - this.top) / this.tall)];
    return cell[0] >= 0 && cell[1] >= 0 && cell[0] < this.across && cell[1] < this.down ? cell : null;
  }

  next(x: number, y: number, side: Side): Cell | null {
    const [nx, ny] = side === 'right' ? [x + 1, y] : [x, y + 1];
    return nx < this.across && ny < this.down ? [nx, ny] : null;
  }

  /** How much is drawn between a square and the next, that has the color of neither, place by place. */
  private inkAt({ width, height, planes }: Tones, x: number, y: number, side: Side): number[] {
    const other = this.next(x, y, side);
    if (!other) return [0];
    const [a, b] = [this.colors[this.at(x, y)], this.colors[this.at(...other)]];
    const isRight = side === 'right';
    const line = isRight ? this.left + (x + 1) * this.wide : this.top + (y + 1) * this.tall;
    const from = isRight ? this.top + y * this.tall : this.left + x * this.wide;
    const [deep, long] = isRight ? [this.wide, this.tall] : [this.tall, this.wide];
    const reach = Math.max(1, Math.round(deep * 0.28));
    const samples: number[] = [];
    for (let along = 0.14; along < 0.9; along += 0.08) {
      const t = Math.round(from + along * long);
      let ink = 0;
      for (let s = Math.round(line) - reach; s <= Math.round(line) + reach; s++) {
        const [px, py] = isRight ? [s, t] : [t, s];
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const i = py * width + px;
        const color: Color = [planes[0][i], planes[1][i], planes[2][i]];
        ink += Math.max(0, Math.min(40, colorDistance(color, a), colorDistance(color, b)) - 4);
      }
      samples.push(ink);
    }
    return samples;
  }
}

/** Ink above this between two squares is a wall. Less is a line of the paper's own grid. */
function wallInk(squares: Squares): number {
  const all = sides.flatMap((side) => squares.ink[side]);
  const usual = median(all);
  const drawn = all.filter((ink) => ink > usual + 14).sort((a, b) => a - b);
  if (drawn.length === 0) return Infinity;
  return usual + 0.4 * (drawn[Math.floor(drawn.length * 0.75)] - usual);
}

type Plan = { floor: boolean[]; walls: Record<Side, boolean[]> };
/** A map has more than one level when colors are tagged so. */
type Plans = {
  floor: boolean[];
  levels: { level: number; plan: Plan }[];
  tags: ColorTag[];
  isByColor: boolean;
};

const around: [number, number, Side][] = [
  [1, 0, 'right'],
  [-1, 0, 'right'],
  [0, 1, 'down'],
  [0, -1, 'down'],
];

/**
 * The squares filled by pouring paint on a spot. Slanted lines hold the paint back as well as straight
 * ones, but so small a gap as a pixel lets it out, so this is only for maps that aren't on squares.
 */
function pourAt(tones: Tones, squares: Squares, spot: Spot): { wet: Uint8Array; filled: Pour[] } {
  const { width, height } = tones;
  const colorAt = colorsOf(tones);
  const inside = (at: number, length: number) => clamp(Math.round(at), 0, length - 1);
  const start = inside(spot.y, height) * width + inside(spot.x, width);
  const color = colorAt(start);
  const wet = new Uint8Array(width * height);
  const queue = [start];
  wet[start] = 1;
  while (queue.length > 0) {
    const i = queue.pop()!;
    const x = i % width;
    for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
      if (next < 0 || next >= wet.length || wet[next] || colorDistance(colorAt(next), color) > 9) continue;
      wet[next] = 1;
      queue.push(next);
    }
  }
  const filled: Pour[] = [];
  for (let y = 0; y < squares.down; y++) {
    for (let x = 0; x < squares.across; x++) {
      const i = squares.at(x, y);
      const part = shareOf(tones, squares, [x, y], 1, (pixel) => wet[pixel] === 1);
      if (part >= 0.4)
        filled.push({
          i,
          isMostly: part >= 0.6 || colorDistance(squares.colors[i], color) < 12,
        });
    }
  }
  return { wet, filled };
}

/** A square that paint ran into. `isMostly` is false where the edge of something else has as much of it. */
type Pour = { i: number; isMostly: boolean };

const colorsOf =
  ({ planes }: Tones) =>
  (i: number): Color => [planes[0][i], planes[1][i], planes[2][i]];

/** How much of a square is something, from 0 to 1, looking at every `step`th pixel each way. */
function shareOf(
  { width, height }: Tones,
  squares: Squares,
  [x, y]: Cell,
  step: number,
  isIt: (pixel: number) => boolean,
): number {
  let [count, all] = [0, 0];
  const [left, top] = [squares.left + x * squares.wide, squares.top + y * squares.tall];
  for (let py = Math.max(0, Math.ceil(top)); py < Math.min(height, top + squares.tall); py += step) {
    for (let px = Math.max(0, Math.ceil(left)); px < Math.min(width, left + squares.wide); px += step) {
      all++;
      if (isIt(py * width + px)) count++;
    }
  }
  return all > 0 ? count / all : 0;
}

/**
 * Adds the squares that keep a thin or slanted hallway in one piece. It covers less than half of some
 * squares, so they don't count as floor, but its pixels go on through them.
 */
function joinHallways(tones: Tones, squares: Squares, floor: boolean[], isDrawn: (pixel: number) => boolean) {
  const { width, height } = tones;
  const { across, down, at } = squares;
  const maybe = new Map<number, { cell: Cell; part: number }>();
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      if (floor[at(x, y)]) continue;
      const part = shareOf(tones, squares, [x, y], 2, isDrawn);
      if (part >= 0.2) maybe.set(at(x, y), { cell: [x, y], part });
    }
  }
  const isIn = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < across && y < down && (floor[at(x, y)] || maybe.has(at(x, y)));
  const known = new Map<string, boolean>();
  /** Whether something goes on across the line between a square and the next. */
  const goesOn = (x: number, y: number, side: Side) => {
    const key = `${side}${at(x, y)}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const isRight = side === 'right';
    const line = Math.round(
      isRight ? squares.left + (x + 1) * squares.wide : squares.top + (y + 1) * squares.tall,
    );
    const from = isRight ? squares.top + y * squares.tall : squares.left + x * squares.wide;
    const [long, end] = isRight ? [squares.tall, height] : [squares.wide, width];
    let count = 0;
    for (let t = Math.max(0, Math.ceil(from)); t < Math.min(end, from + long); t++) {
      const isThrough = [line - 1, line].every((s) => isDrawn(isRight ? t * width + s : s * width + t));
      if (isThrough) count++;
    }
    known.set(key, count >= 2);
    return count >= 2;
  };
  const isJoined = ([ax, ay]: Cell, [bx, by]: Cell) => {
    const [x, y] = [Math.min(ax, bx), Math.min(ay, by)];
    if (floor[at(ax, ay)] && floor[at(bx, by)]) return true;
    return goesOn(x, y, ax === bx ? 'down' : 'right');
  };
  /** Whether the squares around this one hang together without it. */
  const isNeedless = ([x, y]: Cell) => {
    const near = around
      .map(([dx, dy]): Cell => [x + dx, y + dy])
      .filter((cell) => isIn(...cell) && isJoined([x, y], cell));
    if (near.length < 2) return true;
    const reached = [near[0]];
    const seen = new Set([at(...near[0])]);
    for (const [cx, cy] of reached) {
      for (const [dx, dy] of around) {
        const next: Cell = [cx + dx, cy + dy];
        const isClose = Math.abs(next[0] - x) <= 1 && Math.abs(next[1] - y) <= 1;
        if (!isClose || (next[0] === x && next[1] === y) || !isIn(...next) || seen.has(at(...next))) continue;
        if (!isJoined([cx, cy], next)) continue;
        seen.add(at(...next));
        reached.push(next);
      }
    }
    return near.every((cell) => seen.has(at(...cell)));
  };
  // The emptiest go first. What is left at the end holds two parts of the map together.
  const order = [...maybe].sort(([, a], [, b]) => a.part - b.part);
  for (let isDone = false; !isDone;) {
    isDone = true;
    for (const [i, { cell }] of order) {
      if (!maybe.has(i) || !isNeedless(cell)) continue;
      maybe.delete(i);
      isDone = false;
    }
  }
  for (const i of maybe.keys()) floor[i] = true;
}

/**
 * The color of the sea, or of anything else that lies around a part of the map like it. It runs along a
 * good piece of the rim without a break, and there is floor of other colors beside it.
 */
function seaColor({ colors }: Squares, rim: number[], outside: boolean[]): Color | null {
  let best: { color: Color; run: number } | null = null;
  for (let start = 0; start < rim.length; start += 3) {
    if (outside[rim[start]]) continue;
    const color = colors[rim[start]];
    let run = 0;
    // Words at the edge can cover a few squares of it.
    for (let step = 0, missed = 0; step < rim.length && missed < 4; step++) {
      const i = rim[(start + step) % rim.length];
      const isSea = !outside[i] && colorDistance(colors[i], color) < 8;
      missed = isSea ? 0 : missed + 1;
      if (isSea) run++;
    }
    if (run > (best?.run ?? 0)) best = { color, run };
  }
  if (!best || best.run < 0.2 * rim.length) return null;
  const { color } = best;
  const inland = colors.filter((_, i) => !outside[i]);
  const sea = inland.filter((other) => colorDistance(other, color) < 10).length;
  const isLarge = sea > 0.1 * colors.length && inland.length - sea > 0.1 * colors.length;
  return isLarge ? color : null;
}

/** Black that is most of what isn't drawn. Next to rooms of any other color it is the nothing around them. */
function voidColor({ colors }: Squares, outside: boolean[]): Color | null {
  const inland = colors.filter((_, i) => !outside[i]);
  const dark = inland.filter(([lightness]) => lightness < 15);
  const isLarge = dark.length > 0.03 * colors.length && inland.length - dark.length > 0.1 * colors.length;
  return isLarge ? middle(dark) : null;
}

/**
 * Decides for every square whether it is floor or outside. It starts at the rim of the picture,
 * which is nearly always outside, and spreads from there until it meets a wall or another color.
 */
function planOf(
  tones: Tones,
  { colors: palette, labels }: Palette,
  squares: Squares,
  isMeasured: boolean,
  { taps = [], isOnlyTapped = false, tags: chosen = {} }: ReadChoices,
): Plans {
  const { across, down, colors, ink, at } = squares;
  const least = wallInk(squares);
  const walls = {
    right: ink.right.map((value) => value >= least),
    down: ink.down.map((value) => value >= least),
  };
  const wallTo = (x: number, y: number, dx: number, dy: number, side: Side) =>
    walls[side][at(dx < 0 ? x - 1 : x, dy < 0 ? y - 1 : y)];

  // All the way around, from the upper left.
  const rim: Cell[] = [];
  for (let x = 0; x < across; x++) rim.push([x, 0]);
  for (let y = 0; y < down; y++) rim.push([across - 1, y]);
  for (let x = across - 1; x >= 0; x--) rim.push([x, down - 1]);
  for (let y = down - 1; y >= 0; y--) rim.push([0, y]);
  const rimColors = rim.map(([x, y]) => colors[at(x, y)]);
  // The rim color that most of the rim is close to.
  let ground = rimColors.reduce(
    (best, color) => {
      const count = rimColors.filter((other) => colorDistance(color, other) < 10).length;
      return count > best.count ? { color, count } : best;
    },
    { color: rimColors[0], count: 0 },
  ).color;

  // What can be reached from the rim without crossing a line or a change of color is outside.
  const outside = new Array<boolean>(across * down).fill(false);
  /** Spreads from these squares to all that can be reached without crossing a wall or a change of color. */
  const reach = (from: Cell[]) => {
    const queue = from.filter(([x, y]) => !outside[at(x, y)]);
    const reached = [...queue];
    for (const [x, y] of queue) outside[at(x, y)] = true;
    while (queue.length > 0) {
      const [x, y] = queue.pop()!;
      for (const [dx, dy, side] of around) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 0 || ny < 0 || nx >= across || ny >= down || outside[at(nx, ny)]) continue;
        if (wallTo(x, y, dx, dy, side) || colorDistance(colors[at(x, y)], colors[at(nx, ny)]) > 8) continue;
        outside[at(nx, ny)] = true;
        queue.push([nx, ny]);
        reached.push([nx, ny]);
      }
    }
    return reached;
  };
  reach(rim.filter(([x, y]) => colorDistance(colors[at(x, y)], ground) < 18));

  // A photo can show the table around the paper. The paper is then one large area with rooms in it.
  const inTable = outside.filter(Boolean).length;
  const paper = [...outside];
  const table = [...outside];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      if (outside[at(x, y)]) continue;
      const area = reach([[x, y]]);
      const rest = across * down - inTable - area.length;
      const isLarge = area.length > 0.4 * across * down && rest > 0.1 * across * down;
      if (isLarge && dentsIn(squares, area, table) < 0.03 * area.length) {
        for (const cell of area) paper[at(...cell)] = true;
        ground = middle(area.map((cell) => colors[at(...cell)]));
      }
    }
  }
  outside.splice(0, outside.length, ...paper);

  const rimSquares = rim.map((cell) => at(...cell));
  const others = [seaColor(squares, rimSquares, outside), voidColor(squares, outside)].filter(
    (one) => one !== null,
  );
  // A path can cut the sea in two, so all of that color goes.
  colors.forEach((color, i) => (outside[i] ||= others.some((other) => colorDistance(color, other) < 10)));

  const steps: number[] = [];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      for (const side of sides) {
        const other = squares.next(x, y, side);
        if (other && outside[at(x, y)] !== outside[at(...other)]) {
          steps.push(colorDistance(colors[at(x, y)], colors[at(...other)]));
        }
      }
    }
  }
  const step = median(steps);
  const isDrawn = (color: Color) =>
    [ground, ...others].every((other) => colorDistance(color, other) > Math.min(12, step / 2));
  const floor = outside.map((isOutside, i) => {
    // Paper inside and out: only the lines tell what is a room.
    if (step < 8) return !isOutside;
    return !isOutside && isDrawn(colors[i]);
  });
  leaveOutThickWalls(squares, floor);

  // Paper inside and out has one color, and then a line around a room is no hallway either.
  const isByColor = step >= 8;
  const { kinds, marks } = squares;
  const shares = palette.map((_, k) => {
    const same = floor.filter((_, i) => kinds[i] === k);
    return same.length > 0 ? same.filter(Boolean).length / same.length : 0;
  });
  // Writing never covers whole blocks of squares, and a small cave of its own color does.
  const blocks = palette.map(
    (_, k) =>
      marks.filter((mark, i) => mark === k && [1, across, across + 1].every((to) => marks[i + to] === k))
        .length,
  );
  const guessed = palette.map(({ isMark }, k): ColorTag => {
    return (isMark ? isByColor && blocks[k] > 4 : shares[k] > 0.5) ? [1] : 'out';
  });
  const tags = guessed.map((tag, k) => chosen[k] ?? tag);
  for (let i = 0; i < floor.length; i++) {
    const [kind, mark] = [kinds[i], marks[i]];
    if (kind >= 0 && isByColor && !isMeasured) floor[i] = Array.isArray(guessed[kind]);
    if (chosen[kind]) floor[i] = Array.isArray(chosen[kind]);
    if (Array.isArray(tags[mark])) floor[i] = true;
  }
  leaveOutGrid(squares, floor, walls);
  if (isOnlyTapped) floor.fill(false);
  const tapped = new Set<number>();
  /** Where paint ran: 1 if that made it floor, 2 if it took floor away. */
  const poured = new Uint8Array(isMeasured ? 0 : tones.width * tones.height);
  for (const tap of taps) {
    const cell = squares.cellAt(tap);
    if (!cell) continue;
    const { isFloor = !floor[at(...cell)] } = tap;
    const turn = (i: number) => {
      floor[i] = isFloor;
      if (isFloor) tapped.add(i);
      else tapped.delete(i);
    };
    if (isMeasured) {
      areaAt(squares, floor, walls, cell).forEach(turn);
      continue;
    }
    const { wet, filled } = pourAt(tones, squares, tap);
    for (const { i, isMostly } of filled) if (isFloor || isMostly) turn(i);
    for (let i = 0; i < wet.length; i++) if (wet[i]) poured[i] = isFloor ? 1 : 2;
  }

  /** The levels a color is on. One without a tag is on the first, where a tap made floor of it. */
  const levelsOf = (kind: number) => {
    const tag = tags[kind];
    return Array.isArray(tag) ? tag : [1];
  };
  const isGuessed = isByColor && !isOnlyTapped;
  const all = [...new Set(tags.flatMap((_, kind) => levelsOf(kind)))].sort((a, b) => a - b);
  const levels = all.map((level) => {
    const isHere = tags.map((_, kind) => levelsOf(kind).includes(level));
    const part = floor.map((isFloor, i) => {
      const kind = Array.isArray(tags[marks[i]]) ? marks[i] : kinds[i];
      return isFloor && (isHere[kind] ?? level === 1);
    });
    const plan = { floor: part, walls: { right: [...walls.right], down: [...walls.down] } };
    if (!isMeasured) {
      const isDrawnHere = isHere.map((here, kind) => isGuessed && here && Array.isArray(tags[kind]));
      joinHallways(tones, squares, part, (i) =>
        poured[i] ? poured[i] === 1 && isHere[labels[i]] : isDrawnHere[labels[i]],
      );
    }
    tidy(squares, part, plan.walls, isMeasured ? 2 : 1, tapped);
    return { level, plan };
  });
  return { floor: floor.map((_, i) => levels.some(({ plan }) => plan.floor[i])), levels, tags, isByColor };
}

/** Squares of the table with the area on both sides of them. A sheet of paper has none, rooms and hallways do. */
function dentsIn({ across, down, at }: Squares, area: Cell[], table: boolean[]): number {
  const isIn = new Array<boolean>(across * down).fill(false);
  for (const cell of area) isIn[at(...cell)] = true;
  const dents = new Set<number>();
  const look = (line: number[]) => {
    const to = line.findLastIndex((i) => isIn[i]);
    for (const i of line.slice(line.findIndex((i) => isIn[i]) + 1, to + 1)) if (table[i]) dents.add(i);
  };
  for (let y = 0; y < down; y++) look(Array.from({ length: across }, (_, x) => at(x, y)));
  for (let x = 0; x < across; x++) look(Array.from({ length: down }, (_, y) => at(x, y)));
  return dents.size;
}

/** Where walls are as thick as a square, they go all around the floor in a color of their own. */
function leaveOutThickWalls({ across, down, colors, at }: Squares, floor: boolean[]) {
  const inside: number[] = [];
  const edge: number[] = [];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      if (!floor[at(x, y)]) continue;
      inside.push(at(x, y));
      const isEdge = around.some(([dx, dy]) => {
        const [nx, ny] = [x + dx, y + dy];
        return nx >= 0 && ny >= 0 && nx < across && ny < down && !floor[at(nx, ny)];
      });
      if (isEdge) edge.push(at(x, y));
    }
  }
  if (edge.length === 0) return;
  const wall = middle(edge.map((i) => colors[i]));
  const isWall = (i: number) => colorDistance(colors[i], wall) < 9;
  const rest = inside.filter((i) => !isWall(i));
  if (edge.filter(isWall).length < 0.85 * edge.length || rest.length < 0.25 * inside.length) return;
  for (const i of inside) if (isWall(i)) floor[i] = false;
}

/** When most squares of the floor have a line between them, those lines are its grid. */
function leaveOutGrid(squares: Squares, floor: boolean[], walls: Plan['walls']) {
  const { across, down, ink, at } = squares;
  const inner: { side: Side; i: number; ink: number }[] = [];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      for (const side of sides) {
        const other = squares.next(x, y, side);
        const i = at(x, y);
        if (other && floor[i] && floor[at(...other)]) inner.push({ side, i, ink: ink[side][i] });
      }
    }
  }
  const usual = median(inner.map((line) => line.ink));
  if (usual < 14) return;
  for (const line of inner) walls[line.side][line.i] = line.ink > usual * 1.7 + 6;
}

/** The squares around a spot that are floor, or not, like it, up to a wall or another color. */
function areaAt(squares: Squares, floor: boolean[], walls: Plan['walls'], start: Cell): number[] {
  const { across, down, colors, at } = squares;
  const first = at(...start);
  const area = [start];
  const inside = new Set([first]);
  for (const [x, y] of area) {
    for (const [dx, dy, side] of around) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= across || ny >= down) continue;
      const i = at(nx, ny);
      if (inside.has(i) || floor[i] !== floor[first] || colorDistance(colors[i], colors[first]) > 12)
        continue;
      if (walls[side][at(dx < 0 ? nx : x, dy < 0 ? ny : y)]) continue;
      inside.add(i);
      area.push([nx, ny]);
    }
  }
  return [...inside];
}

/**
 * Takes away single squares away from everything, and bits of wall with `most` loose ends or more.
 * Squares that don't follow the map cut into its lines, which leaves a comb of short walls.
 */
function tidy(
  { across, down, at }: Squares,
  floor: boolean[],
  walls: Plan['walls'],
  most: number,
  tapped: Set<number>,
) {
  const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < across && y < down && floor[at(x, y)];
  const isBlock = ([x, y]: Cell) => isFloor(x + 1, y) && isFloor(x, y + 1) && isFloor(x + 1, y + 1);
  const seen = new Set<number>();
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      if (!isFloor(x, y) || seen.has(at(x, y))) continue;
      const group: Cell[] = [[x, y]];
      seen.add(at(x, y));
      for (const [cx, cy] of group) {
        for (const [dx, dy] of around) {
          const [nx, ny] = [cx + dx, cy + dy];
          if (!isFloor(nx, ny) || seen.has(at(nx, ny))) continue;
          seen.add(at(nx, ny));
          group.push([nx, ny]);
        }
      }
      // Words beside a map come out as short strips, or as rows of small boxes when they are blurred.
      const isStrip = group.length < 40 && group.filter(isBlock).length < 0.2 * group.length;
      const lines = group.filter(([cx, cy]) => {
        const [right, below] = [isFloor(cx + 1, cy), isFloor(cx, cy + 1)];
        return (right && walls.right[at(cx, cy)]) || (below && walls.down[at(cx, cy)]);
      });
      const isBoxes = group.length < 150 && lines.length > 0.3 * group.length;
      const isWord = most === 1 && (group.length < 16 || isStrip || isBoxes);
      if ((group.length === 1 || isWord) && !group.some((cell) => tapped.has(at(...cell))))
        for (const cell of group) floor[at(...cell)] = false;
    }
  }
  const isWall = (x: number, y: number, side: Side) => {
    const [a, b] = [isFloor(x, y), side === 'right' ? isFloor(x + 1, y) : isFloor(x, y + 1)];
    return a !== b || (a && b && walls[side][at(x, y)]);
  };
  /** How many walls meet at the corner to the upper left of a square. */
  const meeting = (x: number, y: number) =>
    [
      isWall(x - 1, y - 1, 'right'),
      isWall(x - 1, y, 'right'),
      isWall(x - 1, y - 1, 'down'),
      isWall(x, y - 1, 'down'),
    ].filter(Boolean).length;
  if (most === 1) leaveOutRungs({ across, down }, floor, walls);
  const loose: [Side, number][] = [];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      for (const side of sides) {
        if (!walls[side][at(x, y)] || !isWall(x, y, side)) continue;
        const ends = [side === 'right' ? meeting(x + 1, y) : meeting(x, y + 1), meeting(x + 1, y + 1)];
        if (ends.filter((count) => count === 1).length >= most) loose.push([side, at(x, y)]);
      }
    }
  }
  for (const [side, i] of loose) walls[side][i] = false;
  if (most === 1) leaveOutWords({ across, down }, walls, isWall);
}

/** Walls across a narrow hallway at every square, like a ladder. They are only its blurry edges. */
function leaveOutRungs(
  { across, down }: { across: number; down: number },
  floor: boolean[],
  walls: Plan['walls'],
) {
  for (const [side, step] of [
    ['right', 1],
    ['down', across],
  ] as const) {
    const isRung = walls[side].map((isWall, i) => {
      const isAtEdge = side === 'right' ? i % across === across - 1 : i >= across * (down - 1);
      return isWall && !isAtEdge && floor[i] && floor[i + step];
    });
    for (let i = 0; i < isRung.length; i++) {
      if (!isRung[i] || isRung[i - step]) continue;
      let count = 1;
      while (isRung[i + count * step]) count++;
      if (count >= 3) for (let k = 0; k < count; k++) walls[side][i + k * step] = false;
    }
  }
}

/** Words written on the floor come out as a row of small boxes that touch no other wall. */
function leaveOutWords(
  { across, down }: { across: number; down: number },
  walls: Plan['walls'],
  isWall: (x: number, y: number, side: Side) => boolean,
) {
  const seen = new Set<string>();
  /** The walls that meet at a corner, each with the corner at its other end. */
  const from = (x: number, y: number): { side: Side; cell: Cell; to: Cell }[] =>
    (
      [
        { side: 'right', cell: [x - 1, y - 1], to: [x, y - 1] },
        { side: 'right', cell: [x - 1, y], to: [x, y + 1] },
        { side: 'down', cell: [x - 1, y - 1], to: [x - 1, y] },
        { side: 'down', cell: [x, y - 1], to: [x + 1, y] },
      ] as { side: Side; cell: Cell; to: Cell }[]
    ).filter(({ side, cell }) => isWall(...cell, side));
  for (let y = 1; y < down; y++) {
    for (let x = 1; x < across; x++) {
      if (seen.has(`${x} ${y}`)) continue;
      const corners: Cell[] = [[x, y]];
      seen.add(`${x} ${y}`);
      const lines = new Map<string, { side: Side; i: number }>();
      for (const corner of corners) {
        for (const { side, cell, to } of from(...corner)) {
          const i = cell[1] * across + cell[0];
          lines.set(`${side}${i}`, { side, i });
          if (seen.has(`${to[0]} ${to[1]}`)) continue;
          seen.add(`${to[0]} ${to[1]}`);
          corners.push(to);
        }
      }
      const rows = corners.map((corner) => corner[1]);
      const columns = corners.map((corner) => corner[0]);
      const high = Math.max(...rows) - Math.min(...rows);
      const wide = Math.max(...columns) - Math.min(...columns);
      if (Math.min(high, wide) > 1) continue;
      // The edge of the floor is no line, so turning it off changes nothing.
      for (const { side, i } of lines.values()) walls[side][i] = false;
    }
  }
}

/**
 * The plan as rooms and areas. A shape has no walls inside, and shapes that share a square are open to
 * each other. So a wall with an end in the middle of a room makes two shapes that meet beside it.
 */
function toShapes(squares: Squares, { floor, walls }: Plan): Shape[] {
  const { across, down, at } = squares;
  // The squares around one, with the line between them and whether it is open or a wall. A line belongs to
  // the square left of it or above it, so both sides give it the same name.
  const stepsFrom = (x: number, y: number) =>
    around.flatMap(([dx, dy, side]) => {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= across || ny >= down || !floor[at(nx, ny)]) return [];
      const line = `${side}${at(dx < 0 ? nx : x, dy < 0 ? ny : y)}`;
      return [
        {
          to: [nx, ny] as Cell,
          line,
          isOpen: !walls[side][at(dx < 0 ? nx : x, dy < 0 ? ny : y)],
        },
      ];
    });
  const joined = new Set<string>();
  const used = new Set<number>();
  const shapes: Shape[] = [];
  /** One room or hallway: these squares and every open one that joins on. */
  const grow = (seeds: Cell[]) => {
    // The list grows while it is gone through, so this goes on until no open square joins any more.
    const cells = [...seeds];
    const inside = new Set(cells.map(([x, y]) => at(x, y)));
    for (const [x, y] of cells) {
      for (const { to, isOpen } of stepsFrom(x, y)) {
        const i = at(...to);
        if (!isOpen || inside.has(i) || used.has(i)) continue;
        // A wall between this square and one that is in already means it is another room, reached by a way
        // around.
        if (stepsFrom(...to).some((step) => !step.isOpen && inside.has(at(...step.to)))) continue;
        inside.add(i);
        cells.push(to);
      }
    }
    for (const [x, y] of cells) {
      used.add(at(x, y));
      for (const { to, line } of stepsFrom(x, y)) if (inside.has(at(...to))) joined.add(line);
    }
    shapes.push(toShape(cells));
  };
  // First every square of floor belongs to a room.
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) if (floor[at(x, y)] && !used.has(at(x, y))) grow([[x, y]]);
  }
  // Then the open lines between two rooms that aren't joined: a small shape over both squares makes the
  // opening.
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      if (!floor[at(x, y)]) continue;
      for (const { to, line, isOpen } of stepsFrom(x, y)) {
        if (isOpen && !joined.has(line)) grow([[x, y], to]);
      }
    }
  }
  return shapes;
}

/** A room when the squares fill a whole rectangle, and otherwise an area of any form. */
function toShape(cells: Cell[]): Shape {
  let [x, y] = cells[0];
  let [right, bottom] = cells[0];
  for (const [cx, cy] of cells) {
    [x, y] = [Math.min(x, cx), Math.min(y, cy)];
    [right, bottom] = [Math.max(right, cx), Math.max(bottom, cy)];
  }
  const [width, height] = [right - x + 1, bottom - y + 1];
  return width * height === cells.length ? { kind: 'room', x, y, width, height } : { kind: 'area', cells };
}

/** A door for each opening in a wall between two squares of floor. */
function doorsIn(squares: Squares, { floor, walls }: Plan): Shape[] {
  const doors: Shape[] = [];
  for (let y = 0; y < squares.down; y++) {
    for (let x = 0; x < squares.across; x++) {
      for (const side of sides) {
        const i = squares.at(x, y);
        const other = squares.next(x, y, side);
        if (!other || !floor[i] || !floor[squares.at(...other)]) continue;
        if (!walls[side][i] || !squares.gaps[side][i]) continue;
        const [dx, dy] = side === 'right' ? [1, 0.5] : [0.5, 1];
        doors.push({ kind: 'stamp', icon: 'door', x: x + dx, y: y + dy });
      }
    }
  }
  return doors;
}

/** A door for each mark of a color that stands for doors, on the line nearest to it. */
function taggedDoors(
  { width, height }: Tones,
  { labels }: Palette,
  squares: Squares,
  { floor }: Plan,
  tags: ColorTag[],
): Shape[] {
  if (!tags.includes('door')) return [];
  const isDoor = (i: number) => tags[labels[i]] === 'door';
  const seen = new Uint8Array(width * height);
  const doors = new Map<string, Shape>();
  const isFloor = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < squares.across && y < squares.down && floor[squares.at(x, y)];
  for (let first = 0; first < seen.length; first++) {
    if (seen[first] || !isDoor(first)) continue;
    const mark = [first];
    seen[first] = 1;
    let [left, right, top, bottom] = [width, 0, height, 0];
    for (const i of mark) {
      const [x, y] = [i % width, Math.floor(i / width)];
      [left, right] = [Math.min(left, x), Math.max(right, x + 1)];
      [top, bottom] = [Math.min(top, y), Math.max(bottom, y + 1)];
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= seen.length || seen[next] || !isDoor(next)) continue;
        seen[next] = 1;
        mark.push(next);
      }
    }
    const [wide, tall] = [(right - left) / squares.wide, (bottom - top) / squares.tall];
    // Dots stand for people and things, not for doors.
    if (Math.max(right - left, bottom - top) < 1.4 * Math.min(right - left, bottom - top)) continue;
    // Specks from compression, and whole areas that happen to have the same color.
    if (mark.length < 6 || Math.max(wide, tall) < 0.25 || Math.min(wide, tall) > 3) continue;
    const cx = ((left + right) / 2 - squares.left) / squares.wide;
    const cy = ((top + bottom) / 2 - squares.top) / squares.tall;
    const isUpright = tall >= wide;
    const [x, y] = isUpright ? [Math.round(cx), Math.floor(cy)] : [Math.floor(cx), Math.round(cy)];
    const beside = isUpright ? isFloor(x - 1, y) || isFloor(x, y) : isFloor(x, y - 1) || isFloor(x, y);
    if (!beside) continue;
    const at = isUpright ? { x, y: y + 0.5 } : { x: x + 0.5, y };
    doors.set(`${at.x} ${at.y}`, { kind: 'stamp', icon: 'door', ...at });
  }
  return [...doors.values()];
}

type Edges = [Float32Array, Float32Array];

/** What is known about a picture before any squares are laid on it. */
export type Survey = {
  tones: Tones;
  palette: Palette;
  edges: Edges;
  /** How much lines that should be upright lean to the right, and level ones down, for each pixel. */
  leans: [number, number];
  /** The size of a square, when the map was drawn on some. */
  own: { wide: number; tall: number } | null;
  /** The size of a square to start with. */
  wide: number;
};

/** Looks at the picture once. This takes longest, and nothing the player picks changes it. */
export function* survey(pixels: Pixels): Steps<Survey> {
  let tones = yield* toTones(pixels);
  const { width, height } = tones;
  let [upright, level] = yield* marksOf(tones);
  const leans: [number, number] = [
    yield* leanOf(upright.x, upright.y, upright, width),
    yield* leanOf(level.y, level.x, level, height),
  ];
  if (leans.some((lean) => lean !== 0)) {
    tones = yield* straighten(tones, leans[0], leans[1]);
    [upright, level] = yield* marksOf(tones);
  }
  const edges: Edges = [
    profile(upright.x, upright.y, upright, width, 0),
    profile(level.y, level.x, level, height, 0),
  ];
  const long = Math.max(width, height);
  const [low, high] = [Math.max(6, long / mostAcross), long / fewestAcross];
  const both = yield* measure(edges, low, high);
  const across = yield* measure([edges[0]], low, high);
  const down = yield* measure([edges[1]], low, high);
  const ratio = across.side / down.side;
  // Squares that are a little wider than high, or the reverse. Seen in maps made with a spreadsheet.
  const isOblong =
    Math.abs(ratio - 1) > 0.04 &&
    ratio > 0.6 &&
    ratio < 1.65 &&
    Math.min(across.best, down.best) > 0.45 &&
    across.best + down.best > 2.3 * both.best;
  const hallway = yield* hallwayOf(tones);
  // A hallway is a square wide or more. A few long walls can fit larger squares by chance.
  const isByChance = both.side > long / 12 && both.side > 1.8 * hallway;
  const own =
    both.best <= 0.4 || isByChance
      ? null
      : isOblong
        ? { wide: across.side, tall: down.side }
        : { wide: both.side, tall: both.side };
  const wide = own?.wide ?? (yield* near(edges, hallway * 0.6));
  return { tones, palette: yield* paletteOf(tones), edges, leans, own, wide };
}

/** A size close to this one, that puts the most lines between squares. */
function* near(edges: Edges, side: number): Steps<number> {
  return (yield* measure(edges, side * 0.96, side * 1.04)).side;
}

/** A picture with squares on it. */
export type Laid = Pick<Survey, 'tones' | 'palette' | 'leans'> & {
  squares: Squares;
  isOnOwn: boolean;
};

/** Lays squares of about this size, in pixels. The map's own squares are kept when they are close. */
export function* layGrid(
  { tones, palette, edges, leans, own, wide: usual }: Survey,
  about = usual,
): Steps<Laid> {
  const isOnOwn = own !== null && Math.abs(about / own.wide - 1) < 0.08;
  const side = isOnOwn || about === usual ? about : yield* near(edges, about);
  const [wide, tall] = isOnOwn ? [own.wide, own.tall] : [side, side];
  const lattice = {
    wide,
    tall,
    left: beat(edges[0], wide).start,
    top: beat(edges[1], tall).start,
  };
  const squares = yield* new Squares(tones, lattice).read(tones, palette);
  return { tones, palette, leans, squares, isOnOwn };
}

/** Where a spot of the drawing is on the picture, both from 0 to 1 across and down. */
export function spotOnPicture({ drawing, onPicture, size }: ReadMap, { x, y }: Spot): Spot {
  const [a, b, c, d, left, top] = onPicture;
  const [across, down] = [x * drawing.across, y * drawing.down];
  return {
    x: (a * across + c * down + left) / size.width,
    y: (b * across + d * down + top) / size.height,
  };
}

/** Whether there is floor at a spot of the picture. */
export function isFloorAt({ drawing, floor, onPicture, size }: ReadMap, { x, y }: Spot): boolean {
  const [a, b, c, d, left, top] = onPicture;
  const [px, py] = [x * size.width - left, y * size.height - top];
  const turned = a * d - b * c;
  const cell = [Math.floor((d * px - c * py) / turned), Math.floor((a * py - b * px) / turned)];
  const isOn = cell[0] >= 0 && cell[1] >= 0 && cell[0] < drawing.across && cell[1] < drawing.down;
  return isOn && floor[cell[1] * drawing.across + cell[0]];
}

/**
 * Reads a flat map as rooms and hallways. It is a start for the player to correct: it knows nothing
 * about the game, and a map that isn't drawn on squares only comes out roughly.
 */
export function readMap(
  { tones, palette, leans, squares, isOnOwn }: Laid,
  choices: ReadChoices = {},
): ReadMap {
  const { left, top, wide, tall, across, down } = squares;
  const [right, below] = leans;
  // From the picture to the straightened one.
  const taps = choices.taps?.map(({ x, y, isFloor }): MapTap => {
    const [px, py] = [x * tones.width, y * tones.height];
    const turned = 1 - right * below;
    return {
      x: (px - right * py) / turned,
      y: (py - below * px) / turned,
      isFloor,
    };
  });
  const { levels, tags, floor, isByColor } = planOf(tones, palette, squares, isOnOwn, { ...choices, taps });
  const shapes = levels.flatMap(({ level, plan }) => {
    const doors = isOnOwn ? doorsIn(squares, plan) : [];
    const own = [...toShapes(squares, plan), ...taggedDoors(tones, palette, squares, plan, tags), ...doors];
    return level === 1 ? own : own.map((shape) => ({ ...shape, floor: level }));
  });
  return {
    drawing: { across, down, shapes },
    colors: isByColor
      ? palette.colors.map(({ tone }, index) => ({
          index,
          hex: toHex(tone),
          name: colorName(tone),
          tag: tags[index],
        }))
      : [],
    floor,
    size: { width: tones.width, height: tones.height },
    onPicture: [wide, below * wide, right * tall, tall, left + right * top, top + below * left],
  };
}
