/** Turns the wobbly line of a finger into a straight room or hallway. */

import { clamp } from '@/domain/basics/clamp';
import { eachFloor } from './floors';
import { cellAt, floorCells, roomBetween, type Cell, type Drawing, type Grid, type Shape } from './drawing';

/** A point on the map, counted in squares. */
type Point = [x: number, y: number];

const apart = ([ax, ay]: Point, [bx, by]: Point) => Math.hypot(ax - bx, ay - by);

function inSquares(points: number[], { across, down }: Grid): Point[] {
  const all: Point[] = [];
  for (let i = 0; i < points.length; i += 2) all.push([points[i] * across, points[i + 1] * down]);
  return all;
}

/** How close the ends of a loop come, as a part of its length and in squares. */
const gap = { part: 0.12, least: 1.5, most: 3.5 };
/** Less than this in squares is a line that went there and back. */
const leastInside = 2;

/**
 * How much a drawn loop goes around, in squares. Adding up the corners this way works for any form, and is
 * called the shoelace formula.
 */
function insideOf(loop: Point[]): number {
  const twice = loop.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = loop[(i + 1) % loop.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice) / 2;
}

/** The part of a line that goes around something, or null. What sticks out where it closes is left off. */
function loopIn(line: Point[]): Point[] | null {
  const length = line.reduce((sum, at, i) => (i > 0 ? sum + apart(line[i - 1], at) : 0), 0);
  const near = clamp(length * gap.part, gap.least, gap.most);
  const third = Math.ceil(line.length / 3);
  let best: { from: number; to: number; gap: number } | null = null;
  for (let from = 0; from < third; from++) {
    for (let to = line.length - 1; to >= line.length - third && to > from; to--) {
      const between = apart(line[from], line[to]);
      if (between <= near && (!best || between < best.gap)) best = { from, to, gap: between };
    }
  }
  const loop = best && line.slice(best.from, best.to + 1);
  return loop && insideOf(loop) >= leastInside ? loop : null;
}

/** Only the corners of a line: points that are less than `slack` beside the straight way are left out. */
function cornersOf(line: Point[], slack: number): Point[] {
  const [first, last] = [line[0], line[line.length - 1]];
  const long = apart(first, last);
  let [far, at] = [0, 0];
  for (let i = 1; i < line.length - 1; i++) {
    const [x, y] = line[i];
    const off =
      long === 0
        ? apart(line[i], first)
        : Math.abs((last[0] - first[0]) * (first[1] - y) - (first[0] - x) * (last[1] - first[1])) / long;
    if (off > far) [far, at] = [off, i];
  }
  if (far <= slack) return [first, last];
  return [...cornersOf(line.slice(0, at + 1), slack).slice(0, -1), ...cornersOf(line.slice(at), slack)];
}

/** A side counts as level or upright when it leans less than this. */
const lean = 0.5;
const isLevel = ([ax, ay]: Point, [bx, by]: Point) => Math.abs(by - ay) <= lean * Math.abs(bx - ax);
const isUpright = ([ax, ay]: Point, [bx, by]: Point) => Math.abs(bx - ax) <= lean * Math.abs(by - ay);

/** Makes sides that nearly are level or upright really so. `snap` puts a number on the grid. */
function straighten(corners: Point[], isClosed: boolean, snap: (value: number) => number): Point[] {
  const result = corners.map((at): Point => [...at]);
  for (const [axis, isStraight] of [
    [0, isUpright],
    [1, isLevel],
  ] as const) {
    // Corners joined by such sides share one number, so each run of them is averaged.
    const group = corners.map((_, i) => i);
    const sides = isClosed ? corners.length : corners.length - 1;
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % corners.length;
      if (!isStraight(corners[i], corners[next])) continue;
      const [old, own] = [group[next], group[i]];
      group.forEach((id, k) => {
        if (id === old) group[k] = own;
      });
    }
    group.forEach((id, i) => {
      const same = corners.filter((_, k) => group[k] === id);
      result[i][axis] = snap(same.reduce((sum, at) => sum + at[axis], 0) / same.length);
    });
  }
  return result;
}

/** Whether a point lies inside a loop. */
function isInside(loop: Point[], [x, y]: Point): boolean {
  let inside = false;
  loop.forEach(([ax, ay], i) => {
    const [bx, by] = loop[(i + 1) % loop.length];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
}

/** This far in from a corner, as a part of the width, a circle still counts as a room with four corners. */
const inset = 0.2;
/** Points this close to a side say where it is. */
const band = 0.15;

/** This far in a circle leaves all four corners empty, and a box with soft corners doesn't. */
const roundInset = 0.1;
/** In squares. A smaller one would only look like a room without corners. */
const leastRound = 4;
/** A little more than a true circle, or small ones would look like a cross. */
const soft = 1.1;

type Side = { low: number; high: number };

/** A round room: every square whose middle lies inside the oval. */
function roundRoom(x: Side, y: Side, { across, down }: Grid): Shape {
  const [left, top] = [clamp(Math.round(x.low), 0, across), clamp(Math.round(y.low), 0, down)];
  const [right, bottom] = [clamp(Math.round(x.high), 0, across), clamp(Math.round(y.high), 0, down)];
  const [wide, tall] = [(right - left) / 2, (bottom - top) / 2];
  const cells: Cell[] = [];
  for (let row = top; row < bottom; row++)
    for (let col = left; col < right; col++)
      if (((col + 0.5 - left) / wide - 1) ** 2 + ((row + 0.5 - top) / tall - 1) ** 2 <= soft)
        cells.push([col, row]);
  return { kind: 'area', cells };
}

/** A room from a loop: a rectangle or a round one, or the squares it covers when it is neither. */
function roomFrom(loop: Point[], { across, down }: Grid): Shape {
  // Nobody draws a straight wall. So a wall is where the points near the edge are on average, not where the
  // farthest one is.
  const sides = ([0, 1] as const).map((axis) => {
    const all = loop.map((at) => at[axis]);
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const width = (high - low) * band;
    const mean = (some: number[]) => some.reduce((sum, value) => sum + value, 0) / some.length;
    return {
      low,
      high,
      from: mean(all.filter((value) => value <= low + width)),
      to: mean(all.filter((value) => value >= high - width)),
    };
  });
  const [x, y] = sides;
  const within = ({ low, high }: typeof x, part: number) => low + (high - low) * part;
  /** How many of the four corners it fills, that far in. */
  const cornersIn = (far: number) =>
    [far, 1 - far].flatMap((right) =>
      [far, 1 - far].filter((below) => isInside(loop, [within(x, right), within(y, below)])),
    ).length;
  // A room that fills its corners has four walls. One that misses all four of them is round.
  const isWhole = cornersIn(inset) === 4;
  const isLarge = Math.min(x.high - x.low, y.high - y.low) >= leastRound;
  if (isWhole && isLarge && cornersIn(roundInset) === 0) return roundRoom(x, y, { across, down });
  // Anything else, such as an L, follows the line that was drawn. It is cut in two halves first, because
  // corners are looked for between a beginning and an end.
  if (!isWhole) {
    const half = Math.floor(loop.length / 2);
    const corners = [
      ...cornersOf(loop.slice(0, half + 1), 1).slice(0, -1),
      ...cornersOf([...loop.slice(half), loop[0]], 1).slice(0, -1),
    ];
    const outline = straighten(corners, true, Math.round);
    const cells: Cell[] = [];
    for (let row = 0; row < down; row++)
      for (let col = 0; col < across; col++)
        if (isInside(outline, [col + 0.5, row + 0.5])) cells.push([col, row]);
    if (cells.length >= 3) return { kind: 'area', cells };
  }
  // A usual room: every wall goes to the nearest line of the grid, and it is at least two squares wide.
  const snap = ({ from, to }: typeof x, most: number) => {
    const start = clamp(Math.round(from), 0, most - 2);
    return [start, clamp(Math.round(to), start + 2, most) - 1];
  };
  const [[left, right], [top, bottom]] = [snap(x, across), snap(y, down)];
  return roomBetween([left, top], [right, bottom]);
}

/** Squares a hallway may stop short of a room and still be led into it. */
const shortBy = 2;

/** Leads an end on into the room it nearly reaches. */
function reachRoom(cells: Cell[], floors: Set<string>): Cell[] {
  const [before, end] = cells.slice(-2);
  const [right, below] = [end[0] - before[0], end[1] - before[1]];
  const ahead = (steps: number): Cell => [end[0] + right * steps, end[1] + below * steps];
  if (floors.has(String(end))) return cells;
  for (let steps = 1; steps <= shortBy + 1; steps++) {
    if (floors.has(String(ahead(steps))))
      return [...cells, ...Array.from({ length: steps - 1 }, (_, i) => ahead(i + 1))];
  }
  return cells;
}

/** A hallway from a line: straight pieces from square to square. */
function hallFrom(line: Point[], drawing: Drawing): Shape | null {
  const { across, down, shapes } = drawing;
  const corners = straighten(cornersOf(line, 1), false, (value) => value);
  const stops = corners.map(([x, y]) => cellAt(drawing, { x: x / across, y: y / down }));
  const cells: Cell[] = [stops[0]];
  for (const [toX, toY] of stops.slice(1)) {
    const go = (axis: 0 | 1, to: number) => {
      for (;;) {
        const next: Cell = [...cells[cells.length - 1]];
        if (next[axis] === to) return;
        next[axis] += Math.sign(to - next[axis]);
        cells.push(next);
      }
    };
    const [x, y] = cells[cells.length - 1];
    // A slanted line turns one corner, after the longer way.
    if (Math.abs(toX - x) >= Math.abs(toY - y)) {
      go(0, toX);
      go(1, toY);
    } else {
      go(1, toY);
      go(0, toX);
    }
  }
  if (cells.length < 2) return null;
  const floors = new Set(
    shapes
      .filter(({ kind }) => kind === 'room' || kind === 'area')
      .flatMap((shape) => floorCells(shape).map(String)),
  );
  return { kind: 'path', cells: reachRoom(reachRoom(cells, floors).reverse(), floors).reverse() };
}

/**
 * What a line drawn by hand stands for, on the squares: a loop is a room and anything else a hallway.
 * Null for a line too short to be either.
 */
export function tidy(points: number[], drawing: Drawing): Shape | null {
  const line = inSquares(points, drawing);
  if (line.length < 2) return null;
  const loop = loopIn(line);
  return loop ? roomFrom(loop, drawing) : hallFrom(line, drawing);
}

/** Ends of lines this close, in squares, belong together: a room is often drawn one wall at a time. */
const joins = 1.5;

/** Joins lines whose ends are close, for a room that was drawn in several strokes. */
function joinLines(lines: number[][], grid: Grid): number[][] {
  const left = lines.map((line) => [...line]);
  const turned = (line: number[]) => inSquares(line, { across: 1, down: 1 }).reverse().flat();
  const isNear = (a: number[], b: number[]) =>
    apart(inSquares(a.slice(-2), grid)[0], inSquares(b.slice(0, 2), grid)[0]) <= joins;
  const joined: number[][] = [];
  while (left.length > 0) {
    let line = left.shift()!;
    for (let i = 0; i < left.length; i++) {
      const next = left[i];
      const both = [line, turned(line)].flatMap((a) =>
        [next, turned(next)].flatMap((b) => (isNear(a, b) ? [[...a, ...b]] : [])),
      )[0];
      if (!both) continue;
      line = both;
      left.splice(i, 1);
      i = -1;
    }
    joined.push(line);
  }
  return joined;
}

/** Every line on the map as rooms and hallways. Dots stay as they are. */
export const tidyAll = (drawing: Drawing): Drawing => eachFloor(drawing, tidyFloor);

/** Turns the pen lines of one floor into rooms and hallways. A line that fits neither stays a line. */
function tidyFloor(drawing: Drawing): Drawing {
  const isPen = (shape: Shape) => shape.kind === 'pen';
  const pens = drawing.shapes.flatMap((shape) => (shape.kind === 'pen' ? [shape.points] : []));
  const kept = drawing.shapes.filter((shape) => !isPen(shape));
  let result: Drawing = { ...drawing, shapes: kept };
  const lines = joinLines(pens, drawing);
  // Rooms first, so a hallway finds the room it leads to.
  const isLoop = (points: number[]) => loopIn(inSquares(points, drawing)) !== null;
  for (const points of [...lines.filter(isLoop), ...lines.filter((line) => !isLoop(line))]) {
    const shape = tidy(points, result) ?? { kind: 'pen', points };
    result = { ...result, shapes: [...result.shapes, shape] };
  }
  return result;
}
