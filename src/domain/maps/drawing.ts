/** What a drawing on a map is made of: rooms, hallways, lines, stamps and words on a grid. */

import type { Spot } from './map';
import type { Size } from '@/domain/pictures/picture';
import type { DoorState, StampIcon } from './stamps';

/** A square of the grid, counted from the top left. */
export type Cell = [x: number, y: number];

export type Shape =
  /** Drawn by hand. Each point is two numbers, from 0 to 1 across and down. */
  (
    | { kind: 'pen'; points: number[] }
    | { kind: 'room'; x: number; y: number; width: number; height: number }
    /** A room of any other shape. */
    | { kind: 'area'; cells: Cell[] }
    /** Squares next to each other, in the order they were walked. */
    | { kind: 'path'; cells: Cell[] }
    /** Its middle, in squares. `to` is the map that stairs lead to, with `toFloor` for a floor of it, and `state` is for doors. */
    | {
        kind: 'stamp';
        icon: StampIcon;
        x: number;
        y: number;
        to?: string;
        toFloor?: number;
        state?: DoorState;
        needs?: string;
        /** Quarter turns to the right, for an arrow. Without it, it points right. */
        turn?: number;
      }
    /** Words with their middle here, in squares. */
    | { kind: 'label'; text: string; x: number; y: number }
  ) & {
    /** Its number, for a map with more than one. See `floors.ts`. */
    floor?: number;
  };

/** Squares across and down. */
export type Grid = { across: number; down: number };

/** What the player drew on a map, oldest first. The picture under it is never changed. */
export type Drawing = Grid & { shapes: Shape[] };

/** What a finger draws with. `rooms` turns each line into a room or a hallway. */
export type DrawTool = 'rooms' | 'pen' | 'stamps' | 'erase';

/** Large enough to hit with a finger while the whole map shows on a closed iPhone Duo. */
const mostSquares = 32;

export function gridOf({ width, height }: Size): Grid {
  const side = Math.max(width, height) / mostSquares;
  const count = (length: number) => Math.max(1, Math.round(length / side));
  return { across: count(width), down: count(height) };
}

/** What the player wrote on it, one below the other. */
export const wordsOn = (drawing: Drawing | null): string =>
  (drawing?.shapes ?? [])
    .flatMap((shape) =>
      shape.kind === 'label' ? shape.text : shape.kind === 'stamp' && shape.needs ? shape.needs : [],
    )
    .join('\n');

export const emptyDrawing = (size: Size): Drawing => ({ ...gridOf(size), shapes: [] });

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

function isShape(shape: Shape): boolean {
  if (shape?.floor !== undefined && !Number.isInteger(shape.floor)) return false;
  if (shape?.kind === 'pen') return Array.isArray(shape.points) && shape.points.every(Number.isFinite);
  if (shape?.kind === 'room') return [shape.x, shape.y, shape.width, shape.height].every(isCount);
  if (shape?.kind === 'stamp')
    return typeof shape.icon === 'string' && [shape.x, shape.y].every(Number.isFinite);
  if (shape?.kind === 'label')
    return typeof shape.text === 'string' && [shape.x, shape.y].every(Number.isFinite);
  const hasCells = shape?.kind === 'path' || shape?.kind === 'area';
  return hasCells && Array.isArray(shape.cells) && shape.cells.flat().every(isCount);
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

/** Points closer than this say nothing, and would only make the journal larger. */
const closest = 0.004;
const rounded = (value: number) => Math.round(value * 10_000) / 10_000;

export function lineTo(points: number[], { x, y }: Spot): number[] {
  const [lastX, lastY] = points.slice(-2);
  const isNear = points.length > 0 && Math.hypot(x - lastX, y - lastY) < closest;
  return isNear ? points : [...points, rounded(x), rounded(y)];
}

/** The squares a room or a path covers. */
export function floorCells(shape: Shape): Cell[] {
  if (shape.kind === 'pen' || shape.kind === 'stamp' || shape.kind === 'label') return [];
  if (shape.kind !== 'room') return shape.cells;
  const { x, y, width, height } = shape;
  return Array.from({ length: width * height }, (_, i) => [x + (i % width), y + Math.floor(i / width)]);
}

/** How far beside a line still counts as on it, in squares. */
const reach = 0.9;
/** A stamp is larger than a square. */
export const stampReach = 1.2;

/** `wide` makes a finger reach further, for squares that are tiny on the screen. */
function isUnder(shape: Shape, grid: Grid, spot: Spot, wide = 1): boolean {
  if (shape.kind === 'stamp' || shape.kind === 'label')
    return Math.hypot(shape.x - spot.x * grid.across, shape.y - spot.y * grid.down) <= stampReach * wide;
  if (shape.kind !== 'pen') {
    const [x, y] = cellAt(grid, spot);
    return floorCells(shape).some((at) => at[0] === x && at[1] === y);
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
    if (Math.hypot(px - ax - along * (bx - ax), py - ay - along * (by - ay)) <= reach * wide) return true;
  }
  return false;
}

/** What lies on top goes first when something is tapped or rubbed out. */
export const layers = ['stamps', 'lines', 'floors'] as const;
export type Layer = (typeof layers)[number];
export const layerOf = ({ kind }: Shape): Layer =>
  kind === 'stamp' || kind === 'label' ? 'stamps' : kind === 'pen' ? 'lines' : 'floors';

/** The shape at a spot: the newest one, and lines before the rooms under them. */
export function shapeAt(
  { shapes, ...grid }: Drawing,
  spot: Spot,
  among: readonly Layer[] = layers,
  wide = 1,
): Shape | null {
  const found = shapes.filter((shape) => isUnder(shape, grid, spot, wide)).reverse();
  // Two stamps can both be in reach, and the nearest is the one that was meant.
  const off = (shape: Shape) =>
    shape.kind === 'stamp' || shape.kind === 'label'
      ? Math.hypot(shape.x - spot.x * grid.across, shape.y - spot.y * grid.down)
      : 0;
  found.sort((a, b) => off(a) - off(b));
  return among.flatMap((layer) => found.filter((shape) => layerOf(shape) === layer))[0] ?? null;
}

/** Steps along a line while it is cut, in squares. */
const cut = 0.25;

/** What is left of a line around a spot: nothing, one piece or two. */
function cutLine(
  { points }: Shape & { kind: 'pen' },
  { across, down }: Grid,
  spot: Spot,
  wide: number,
): Shape[] {
  const pieces: number[][] = [[]];
  const add = (x: number, y: number) => {
    if (Math.hypot((x - spot.x) * across, (y - spot.y) * down) > reach * wide) pieces.at(-1)!.push(x, y);
    else if (pieces.at(-1)!.length > 0) pieces.push([]);
  };
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [points[i], points[i + 1]];
    if (i > 0) {
      const [right, below] = [x - points[i - 2], y - points[i - 1]];
      const steps = Math.ceil(Math.hypot(right * across, below * down) / cut);
      // Only a long side needs points in between, and only near the spot.
      const side: Shape = { kind: 'pen', points: points.slice(i - 2, i + 2) };
      if (steps > 1 && isUnder(side, { across, down }, spot, wide)) {
        for (let step = 1; step < steps; step++)
          add(
            rounded(points[i - 2] + (right * step) / steps),
            rounded(points[i - 1] + (below * step) / steps),
          );
      }
    }
    add(x, y);
  }
  // A single point that is left over would show as a dot nobody drew.
  return pieces.filter((piece) => piece.length > 2).map((piece) => ({ kind: 'pen', points: piece }));
}

/** What is left of a room or a path without the squares around a spot. */
function cutFloor(shape: Shape, { across, down }: Grid, spot: Spot, wide: number): Shape[] {
  const isGone = ([x, y]: Cell) =>
    Math.hypot(x + 0.5 - spot.x * across, y + 0.5 - spot.y * down) <= reach * wide;
  const cells = floorCells(shape);
  if (!cells.some(isGone)) return [shape];
  if (shape.kind !== 'path') {
    const left = cells.filter((cell) => !isGone(cell));
    return left.length > 0 ? [{ kind: 'area', cells: left }] : [];
  }
  const runs: Cell[][] = [[]];
  for (const cell of cells) {
    if (!isGone(cell)) runs.at(-1)!.push(cell);
    else if (runs.at(-1)!.length > 0) runs.push([]);
  }
  return runs.filter((run) => run.length > 0).map((run) => ({ kind: 'path', cells: run }));
}

/**
 * Rubs out what is under a finger. What lies on top goes first, and `among` says which layers count.
 * Null when there is nothing.
 */
export function rubOut(
  drawing: Drawing,
  spot: Spot,
  among: readonly Layer[] = layers,
  wide = 1,
): { drawing: Drawing; layer: Layer } | null {
  const { shapes, across, down } = drawing;
  const grid = { across, down };
  for (const layer of among) {
    let isCut = false;
    const left = shapes.flatMap((shape) => {
      if (layerOf(shape) !== layer) return [shape];
      const isWhole = shape.kind === 'pen' || shape.kind === 'stamp' || shape.kind === 'label';
      if (isWhole && !isUnder(shape, grid, spot, wide)) return [shape];
      if (shape.kind === 'stamp' || shape.kind === 'label') {
        isCut = true;
        return [];
      }
      const rest =
        shape.kind === 'pen' ? cutLine(shape, grid, spot, wide) : cutFloor(shape, grid, spot, wide);
      if (rest[0] !== shape) isCut = true;
      return rest;
    });
    if (isCut) return { drawing: { ...drawing, shapes: left }, layer };
  }
  return null;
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
  const inRooms = new Set<string>();
  for (const shape of shapes) {
    if (shape.kind !== 'room' && shape.kind !== 'area') continue;
    const cells = floorCells(shape);
    const own = new Set(cells.map(([x, y]) => key(x, y)));
    for (const [x, y] of cells) {
      filled.add(key(x, y));
      inRooms.add(key(x, y));
      if (own.has(key(x - 1, y))) doors.add(between([x - 1, y], [x, y]));
      if (own.has(key(x, y - 1))) doors.add(between([x, y - 1], [x, y]));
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
      if (inRooms.has(key(...ahead))) doors.add(between(end, ahead));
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
