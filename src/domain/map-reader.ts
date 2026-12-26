import type { Cell, Drawing, Shape } from './drawing';
import type { Spot } from './map';
import type { Size } from './picture';
import type { Steps } from './steps';

/** A picture as rows of red, green, blue and alpha. */
export type Pixels = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

/** Where the squares lie on the picture, in its pixels. */
type Lattice = { left: number; top: number; wide: number; tall: number };

export type ReadChoices = {
  /** Spots the player tapped, from 0 to 1 across and down. Each turns its area into floor, or back. */
  taps?: Spot[];
  /** Starts with nothing, so that only what is tapped becomes floor. */
  isOnlyTapped?: boolean;
};

export type ReadMap = {
  drawing: Drawing;
  /** Puts the squares of the drawing where they are on the picture, in its pixels, as an SVG matrix. */
  onPicture: [number, number, number, number, number, number];
  /** The size of the picture that was read. */
  size: Size;
};

/** More squares than this are too small to hit with a finger. */
const mostAcross = 80;
const fewestAcross = 6;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

/** Lightness and two color axes, spaced so that equal steps look about equal. */
type Tones = { width: number; height: number; planes: [Float32Array, Float32Array, Float32Array] };

const curve = Float32Array.from({ length: 256 }, (_, i) => {
  const part = i / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
});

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

type Color = [number, number, number];
const apart = (a: Color, b: Color) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A mark where the picture changes across, or down, and how much. */
type Marks = { x: Uint16Array; y: Uint16Array; by: Float32Array; count: number };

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
function* leanOf(
  along: Uint16Array,
  over: Uint16Array,
  marks: Marks,
  length: number,
): Steps<number> {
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
  return widths.find((wide) => (left -= 1 / wide) <= 0) ?? Math.max(width, height) / 32;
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
  *read(tones: Tones): Steps<this> {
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
        ink += Math.max(0, Math.min(40, apart(color, a), apart(color, b)) - 4);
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
function pourAt({ width, height, planes }: Tones, squares: Squares, spot: Spot): number[] {
  const colorAt = (i: number): Color => [planes[0][i], planes[1][i], planes[2][i]];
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
      if (next < 0 || next >= wet.length || wet[next] || apart(colorAt(next), color) > 9) continue;
      wet[next] = 1;
      queue.push(next);
    }
  }
  const filled: number[] = [];
  for (let y = 0; y < squares.down; y++) {
    for (let x = 0; x < squares.across; x++) {
      let [count, all] = [0, 0];
      const [left, top] = [squares.left + x * squares.wide, squares.top + y * squares.tall];
      for (let py = Math.max(0, Math.ceil(top)); py < Math.min(height, top + squares.tall); py++) {
        for (let px = Math.max(0, Math.ceil(left)); px < Math.min(width, left + squares.wide); px++) {
          all++;
          count += wet[py * width + px];
        }
      }
      if (all > 0 && count >= 0.4 * all) filled.push(squares.at(x, y));
    }
  }
  return filled;
}

function planOf(
  tones: Tones,
  squares: Squares,
  isMeasured: boolean,
  { taps = [], isOnlyTapped = false }: ReadChoices,
): Plan {
  const { across, down, colors, ink, at } = squares;
  const least = wallInk(squares);
  const walls = {
    right: ink.right.map((value) => value >= least),
    down: ink.down.map((value) => value >= least),
  };
  const wallTo = (x: number, y: number, dx: number, dy: number, side: Side) =>
    walls[side][at(dx < 0 ? x - 1 : x, dy < 0 ? y - 1 : y)];

  const rim: Cell[] = [];
  for (let x = 0; x < across; x++) rim.push([x, 0], [x, down - 1]);
  for (let y = 0; y < down; y++) rim.push([0, y], [across - 1, y]);
  const rimColors = rim.map(([x, y]) => colors[at(x, y)]);
  // The rim color that most of the rim is close to.
  let ground = rimColors.reduce(
    (best, color) => {
      const count = rimColors.filter((other) => apart(color, other) < 10).length;
      return count > best.count ? { color, count } : best;
    },
    { color: rimColors[0], count: 0 },
  ).color;

  // What can be reached from the rim without crossing a line or a change of color is outside.
  const outside = new Array<boolean>(across * down).fill(false);
  const reach = (from: Cell[]) => {
    const queue = from.filter(([x, y]) => !outside[at(x, y)]);
    const reached = [...queue];
    for (const [x, y] of queue) outside[at(x, y)] = true;
    while (queue.length > 0) {
      const [x, y] = queue.pop()!;
      for (const [dx, dy, side] of around) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 0 || ny < 0 || nx >= across || ny >= down || outside[at(nx, ny)]) continue;
        if (wallTo(x, y, dx, dy, side) || apart(colors[at(x, y)], colors[at(nx, ny)]) > 8) continue;
        outside[at(nx, ny)] = true;
        queue.push([nx, ny]);
        reached.push([nx, ny]);
      }
    }
    return reached;
  };
  reach(rim.filter(([x, y]) => apart(colors[at(x, y)], ground) < 18));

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

  const steps: number[] = [];
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      for (const side of sides) {
        const other = squares.next(x, y, side);
        if (other && outside[at(x, y)] !== outside[at(...other)]) {
          steps.push(apart(colors[at(x, y)], colors[at(...other)]));
        }
      }
    }
  }
  const step = median(steps);
  const floor = outside.map((isOutside, i) => {
    // Paper inside and out: only the lines tell what is a room.
    if (step < 8) return !isOutside;
    return !isOutside && apart(colors[i], ground) > Math.min(12, step / 2);
  });
  leaveOutThickWalls(squares, floor);
  leaveOutGrid(squares, floor, walls);
  if (isOnlyTapped) floor.fill(false);
  for (const tap of taps) {
    const cell = squares.cellAt(tap);
    if (!cell) continue;
    const isFloor = !floor[at(...cell)];
    const area = isMeasured ? areaAt(squares, floor, walls, cell) : pourAt(tones, squares, tap);
    for (const i of area) floor[i] = isFloor;
  }
  tidy(squares, floor, walls, isMeasured ? 2 : 1);
  return { floor, walls };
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
  const isWall = (i: number) => apart(colors[i], wall) < 9;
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
      if (inside.has(i) || floor[i] !== floor[first] || apart(colors[i], colors[first]) > 12) continue;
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
function tidy({ across, down, at }: Squares, floor: boolean[], walls: Plan['walls'], most: number) {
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
      // Words beside a map come out as short strips, and a hallway is wider than one small square.
      const isWord = most === 1 && group.length < 40 && group.filter(isBlock).length < 0.2 * group.length;
      if (group.length === 1 || isWord) for (const cell of group) floor[at(...cell)] = false;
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
}

/**
 * The plan as rooms and areas. A shape has no walls inside, and shapes that share a square are open to
 * each other. So a wall with an end in the middle of a room makes two shapes that meet beside it.
 */
function toShapes(squares: Squares, { floor, walls }: Plan): Shape[] {
  const { across, down, at } = squares;
  const stepsFrom = (x: number, y: number) =>
    around.flatMap(([dx, dy, side]) => {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= across || ny >= down || !floor[at(nx, ny)]) return [];
      const line = `${side}${at(dx < 0 ? nx : x, dy < 0 ? ny : y)}`;
      return [{ to: [nx, ny] as Cell, line, isOpen: !walls[side][at(dx < 0 ? nx : x, dy < 0 ? ny : y)] }];
    });
  const joined = new Set<string>();
  const used = new Set<number>();
  const shapes: Shape[] = [];
  const grow = (seeds: Cell[]) => {
    const cells = [...seeds];
    const inside = new Set(cells.map(([x, y]) => at(x, y)));
    for (const [x, y] of cells) {
      for (const { to, isOpen } of stepsFrom(x, y)) {
        const i = at(...to);
        if (!isOpen || inside.has(i) || used.has(i)) continue;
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
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) if (floor[at(x, y)] && !used.has(at(x, y))) grow([[x, y]]);
  }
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

type Edges = [Float32Array, Float32Array];

/** What is known about a picture before any squares are laid on it. */
export type Survey = {
  tones: Tones;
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
  const own =
    both.best <= 0.4
      ? null
      : isOblong
        ? { wide: across.side, tall: down.side }
        : { wide: both.side, tall: both.side };
  const wide = own?.wide ?? (yield* near(edges, (yield* hallwayOf(tones)) * 0.6));
  return { tones, edges, leans, own, wide };
}

/** A size close to this one, that puts the most lines between squares. */
function* near(edges: Edges, side: number): Steps<number> {
  return (yield* measure(edges, side * 0.96, side * 1.04)).side;
}

/** A picture with squares on it. */
export type Laid = Pick<Survey, 'tones' | 'leans'> & { squares: Squares; isOnOwn: boolean };

/** Lays squares of about this size, in pixels. The map's own squares are kept when they are close. */
export function* layGrid(
  { tones, edges, leans, own, wide: usual }: Survey,
  about = usual,
): Steps<Laid> {
  const isOnOwn = own !== null && Math.abs(about / own.wide - 1) < 0.08;
  const side = isOnOwn || about === usual ? about : yield* near(edges, about);
  const [wide, tall] = isOnOwn ? [own.wide, own.tall] : [side, side];
  const lattice = { wide, tall, left: beat(edges[0], wide).start, top: beat(edges[1], tall).start };
  const squares = yield* new Squares(tones, lattice).read(tones);
  return { tones, leans, squares, isOnOwn };
}

/** Where a spot of the drawing is on the picture, both from 0 to 1 across and down. */
export function spotOnPicture({ drawing, onPicture, size }: ReadMap, { x, y }: Spot): Spot {
  const [a, b, c, d, left, top] = onPicture;
  const [across, down] = [x * drawing.across, y * drawing.down];
  return { x: (a * across + c * down + left) / size.width, y: (b * across + d * down + top) / size.height };
}

/**
 * Reads a flat map as rooms and hallways. It is a start for the player to correct: it knows nothing
 * about the game, and a map that isn't drawn on squares only comes out roughly.
 */
export function readMap({ tones, leans, squares, isOnOwn }: Laid, choices: ReadChoices = {}): ReadMap {
  const { left, top, wide, tall, across, down } = squares;
  const [right, below] = leans;
  // From the picture to the straightened one.
  const taps = choices.taps?.map(({ x, y }): Spot => {
    const [px, py] = [x * tones.width, y * tones.height];
    const turned = 1 - right * below;
    return { x: (px - right * py) / turned, y: (py - below * px) / turned };
  });
  const plan = planOf(tones, squares, isOnOwn, { ...choices, taps });
  const shapes = toShapes(squares, plan);
  return {
    drawing: { across, down, shapes: isOnOwn ? [...shapes, ...doorsIn(squares, plan)] : shapes },
    size: { width: tones.width, height: tones.height },
    onPicture: [wide, below * wide, right * tall, tall, left + right * top, top + below * left],
  };
}
