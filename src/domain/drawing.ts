import type { Spot } from './map';
import type { Size } from './picture';

/** A square of the grid, counted from the top left. */
export type Cell = [x: number, y: number];

export type Shape =
  /** Drawn by hand. Each point is two numbers, from 0 to 1 across and down. */
  | { kind: 'pen'; points: number[] }
  | { kind: 'room'; x: number; y: number; width: number; height: number }
  /** Squares next to each other, in the order they were walked. */
  | { kind: 'path'; cells: Cell[] };

/** Squares across and down. */
export type Grid = { across: number; down: number };

/** What the player drew on a map, oldest first. The picture under it is never changed. */
export type Drawing = Grid & { shapes: Shape[] };

/** What a finger draws with. */
export type DrawTool = Shape['kind'] | 'erase';

/** Large enough to hit with a finger while the whole map shows on a closed iPhone Duo. */
const mostSquares = 32;

export function gridOf({ width, height }: Size): Grid {
  const side = Math.max(width, height) / mostSquares;
  const count = (length: number) => Math.max(1, Math.round(length / side));
  return { across: count(width), down: count(height) };
}

export const emptyDrawing = (size: Size): Drawing => ({ ...gridOf(size), shapes: [] });

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

function isShape(shape: Shape): boolean {
  if (shape?.kind === 'pen') return Array.isArray(shape.points) && shape.points.every(Number.isFinite);
  if (shape?.kind === 'room') return [shape.x, shape.y, shape.width, shape.height].every(isCount);
  return shape?.kind === 'path' && Array.isArray(shape.cells) && shape.cells.flat().every(isCount);
}

/** Null for nothing drawn. What can't be read is left out, so the map itself always opens. */
export function readDrawing(saved: string | null): Drawing | null {
  if (!saved) return null;
  try {
    const { across, down, shapes } = JSON.parse(saved) as Drawing;
    if (!isCount(across) || !isCount(down) || !across || !down || !Array.isArray(shapes)) return null;
    const known = shapes.filter(isShape);
    return known.length > 0 ? { across, down, shapes: known } : null;
  } catch {
    return null;
  }
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const cellAt = ({ across, down }: Grid, { x, y }: Spot): Cell => [
  clamp(Math.floor(x * across), 0, across - 1),
  clamp(Math.floor(y * down), 0, down - 1),
];

/** The room between two corners, whichever way the finger went. */
export function roomBetween([ax, ay]: Cell, [bx, by]: Cell): Shape {
  return {
    kind: 'room',
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    width: Math.abs(ax - bx) + 1,
    height: Math.abs(ay - by) + 1,
  };
}

/** How far past the middle of a square the finger goes before the path follows, in squares. */
const wobble = 0.75;

/** The path once the finger is at `to`. A shaky line stays straight, and going back takes squares off. */
export function walkTo(cells: Cell[], grid: Grid, to: Spot): Cell[] {
  const walked = [...cells];
  const goal = {
    x: clamp(to.x * grid.across, 0.5, grid.across - 0.5),
    y: clamp(to.y * grid.down, 0.5, grid.down - 0.5),
  };
  for (;;) {
    const [x, y] = walked[walked.length - 1];
    const [right, down] = [goal.x - x - 0.5, goal.y - y - 0.5];
    if (Math.max(Math.abs(right), Math.abs(down)) <= wobble) return walked;
    const next: Cell =
      Math.abs(right) >= Math.abs(down) ? [x + Math.sign(right), y] : [x, y + Math.sign(down)];
    const before = walked[walked.length - 2];
    if (before && before[0] === next[0] && before[1] === next[1]) walked.pop();
    else walked.push(next);
  }
}

/** Points closer than this say nothing, and would only make the journal larger. */
const closest = 0.004;
const rounded = (value: number) => Math.round(clamp(value, 0, 1) * 10_000) / 10_000;

export function lineTo(points: number[], { x, y }: Spot): number[] {
  const [lastX, lastY] = points.slice(-2);
  const isNear = points.length > 0 && Math.hypot(x - lastX, y - lastY) < closest;
  return isNear ? points : [...points, rounded(x), rounded(y)];
}

/** Whether a shape is more than the start of a touch. A tap draws a dot, but no room and no path. */
export const isDrawn = (shape: Shape): boolean =>
  shape.kind === 'pen'
    ? shape.points.length >= 2
    : shape.kind === 'room'
      ? shape.width > 1 && shape.height > 1
      : shape.cells.length > 1;

const inRoom = (room: Shape & { kind: 'room' }, x: number, y: number) =>
  x >= room.x && y >= room.y && x < room.x + room.width && y < room.y + room.height;

/** How far beside a line still counts as on it, in squares. */
const reach = 0.9;

function isUnder(shape: Shape, grid: Grid, spot: Spot): boolean {
  if (shape.kind !== 'pen') {
    const [x, y] = cellAt(grid, spot);
    return shape.kind === 'room' ? inRoom(shape, x, y) : shape.cells.some((at) => at[0] === x && at[1] === y);
  }
  const [px, py] = [spot.x * grid.across, spot.y * grid.down];
  const { points } = shape;
  for (let i = 0; i < points.length; i += 2) {
    const [ax, ay] = [points[i] * grid.across, points[i + 1] * grid.down];
    const [bx, by] = [
      (points[i + 2] ?? points[i]) * grid.across,
      (points[i + 3] ?? points[i + 1]) * grid.down,
    ];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const along = long === 0 ? 0 : clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / long, 0, 1);
    if (Math.hypot(px - ax - along * (bx - ax), py - ay - along * (by - ay)) <= reach) return true;
  }
  return false;
}

/** Lines lie on top of the rooms, so they go first. */
export const layerOf = ({ kind }: Shape) => (kind === 'pen' ? 'lines' : 'floors');
export type Layer = ReturnType<typeof layerOf>;

/** The shape to rub out at a spot: the newest one, and lines before the rooms under them. */
export function shapeAt({ shapes, ...grid }: Drawing, spot: Spot, only?: Layer): Shape | null {
  const found = shapes.filter((shape) => isUnder(shape, grid, spot)).reverse();
  return (
    (['lines', 'floors'] as const)
      .filter((layer) => !only || layer === only)
      .flatMap((layer) => found.filter((shape) => layerOf(shape) === layer))
      .at(0) ?? null
  );
}

const key = (x: number, y: number) => `${x},${y}`;
/** The side between two squares that touch. */
const between = ([ax, ay]: Cell, [bx, by]: Cell) => [key(ax, ay), key(bx, by)].sort().join('|');

/**
 * Rooms and paths as two SVG paths, in squares. Rooms that overlap become one, and a path that
 * runs into a room opens a doorway there.
 */
export function floorPlan(shapes: Shape[]): { floor: string; walls: string } {
  const filled = new Set<string>();
  const doors = new Set<string>();
  const rooms = shapes.filter((shape) => shape.kind === 'room');
  for (const room of rooms) {
    for (let y = room.y; y < room.y + room.height; y++) {
      for (let x = room.x; x < room.x + room.width; x++) {
        filled.add(key(x, y));
        if (x > room.x) doors.add(between([x - 1, y], [x, y]));
        if (y > room.y) doors.add(between([x, y - 1], [x, y]));
      }
    }
  }
  for (const shape of shapes) {
    if (shape.kind !== 'path') continue;
    const { cells } = shape;
    cells.forEach((cell, i) => {
      filled.add(key(...cell));
      if (i > 0) doors.add(between(cells[i - 1], cell));
    });
    // A path that stops right in front of a room leads into it.
    for (const [end, before] of [
      [cells.at(-1), cells.at(-2)],
      [cells[0], cells[1]],
    ]) {
      if (!end || !before) continue;
      const ahead: Cell = [2 * end[0] - before[0], 2 * end[1] - before[1]];
      if (rooms.some((room) => inRoom(room, ...ahead))) doors.add(between(end, ahead));
    }
  }
  let floor = '';
  let walls = '';
  for (const at of filled) {
    const [x, y] = at.split(',').map(Number);
    floor += `M${x} ${y}h1v1h-1z`;
    const sides: [Cell, string][] = [
      [[x, y - 1], `M${x} ${y}h1`],
      [[x - 1, y], `M${x} ${y}v1`],
      [[x, y + 1], `M${x} ${y + 1}h1`],
      [[x + 1, y], `M${x + 1} ${y}v1`],
    ];
    sides.forEach(([[otherX, otherY], line], side) => {
      const isFilled = filled.has(key(otherX, otherY));
      // Between two filled squares, one of them draws it.
      if (!isFilled || (side < 2 && !doors.has(between([x, y], [otherX, otherY])))) walls += line;
    });
  }
  return { floor, walls };
}

/** A line by hand as an SVG path, in squares, with its corners rounded off. */
export function penLine({ points }: Shape & { kind: 'pen' }, { across, down }: Grid): string {
  const at = (i: number) => [points[i * 2] * across, points[i * 2 + 1] * down];
  const say = (...numbers: number[]) => numbers.map((number) => Number(number.toFixed(2))).join(' ');
  const count = points.length / 2;
  const [x, y] = at(0);
  // A line of no length still shows as a dot, because its ends are round.
  if (count === 1) return `M${say(x, y)}h0.01`;
  let path = `M${say(x, y)}`;
  for (let i = 1; i < count - 1; i++) {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
    path += `Q${say(ax, ay, (ax + bx) / 2, (ay + by) / 2)}`;
  }
  return `${path}L${say(...at(count - 1))}`;
}
