/** Makes a map larger while it is drawn on, without moving what is there. */

import type { Size } from '@/domain/pictures/picture';

import { gridOf, type Drawing, type Grid, type Shape } from './drawing';
import { bitsOn, type Fog } from './fog';
import type { MapView, Spot } from './map';

/**
 * A map that grew: how many squares it has now, and where in those the sheet or picture lies that was
 * there at first. Null for a map that never did.
 */
export type Canvas = Grid & { left: number; top: number; wide: number; tall: number };

/** Squares added on each side. */
export type Growth = { left: number; top: number; right: number; bottom: number };

const number = '(\\d+(?:\\.\\d+)?)';
const written = new RegExp(`^${number}x${number}@${number},${number},${number}x${number}$`);

/**
 * Reads how a map was made larger, as the database keeps it. Null means it never was, or that it can't be
 * read.
 */
export function readCanvas(saved: string | null): Canvas | null {
  const found = written
    .exec(saved ?? '')
    ?.slice(1)
    .map(Number);
  if (!found) return null;
  const [across, down, left, top, wide, tall] = found;
  return across > 0 && down > 0 && wide > 0 && tall > 0 ? { across, down, left, top, wide, tall } : null;
}

export const writeCanvas = ({ across, down, left, top, wide, tall }: Canvas) =>
  `${across}x${down}@${left},${top},${wide}x${tall}`;

/** How large the whole map is, from the size of what was there at first. */
export const sizeOn = ({ width, height }: Size, canvas: Canvas | null): Size =>
  canvas
    ? { width: (width * canvas.across) / canvas.wide, height: (height * canvas.down) / canvas.tall }
    : { width, height };

export const gridOn = (size: Size, canvas: Canvas | null): Grid =>
  canvas ? { across: Math.round(canvas.across), down: Math.round(canvas.down) } : gridOf(size);

/** What was there at first, from 0 to 1 across and down. */
export const firstPart = ({ across, down, left, top, wide, tall }: Canvas) => ({
  x: left / across,
  y: top / down,
  width: wide / across,
  height: tall / down,
});

const grownGrid = ({ across, down }: Grid, by: Growth): Grid => ({
  across: across + by.left + by.right,
  down: down + by.top + by.bottom,
});

/** `grid` is the one the squares of `by` belong to. */
export function growCanvas(canvas: Canvas | null, grid: Grid, by: Growth): Canvas {
  const old = canvas ?? { ...grid, left: 0, top: 0, wide: grid.across, tall: grid.down };
  const [x, y] = [grid.across / old.across, grid.down / old.down];
  const tidy = (value: number) => Number(value.toFixed(3));
  return {
    ...grownGrid(grid, by),
    left: tidy(old.left * x + by.left),
    top: tidy(old.top * y + by.top),
    wide: tidy(old.wide * x),
    tall: tidy(old.tall * y),
  };
}

const exact = (value: number) => Math.round(value * 100_000) / 100_000;

/**
 * Where a spot is after the map grew. Spots are kept as a share of the map, from 0 to 1, so when squares
 * are added every share changes although nothing moves.
 */
export function growSpot({ x, y, ...rest }: Spot, grid: Grid, by: Growth): Spot {
  const { across, down } = grownGrid(grid, by);
  return {
    ...rest,
    x: exact((x * grid.across + by.left) / across),
    y: exact((y * grid.down + by.top) / down),
  };
}

/** The same for a pen line, whose points are one long row: x, y, x, y. */
export function growPoints(points: number[], grid: Grid, by: Growth): number[] {
  const grown: number[] = [];
  for (let i = 0; i < points.length; i += 2) {
    const { x, y } = growSpot({ x: points[i], y: points[i + 1] }, grid, by);
    grown.push(x, y);
  }
  return grown;
}

/**
 * The same for a whole drawing. Lines are kept as shares and everything else in squares, so each moves in
 * its own way.
 */
export function growDrawing(drawing: Drawing, by: Growth): Drawing {
  const move = (shape: Shape): Shape => {
    if (shape.kind === 'pen') return { ...shape, points: growPoints(shape.points, drawing, by) };
    if (shape.kind === 'path' || shape.kind === 'area') {
      return { ...shape, cells: shape.cells.map(([x, y]) => [x + by.left, y + by.top]) };
    }
    return { ...shape, x: shape.x + by.left, y: shape.y + by.top };
  };
  return { ...grownGrid(drawing, by), shapes: drawing.shapes.map(move) };
}

/** What is new is covered, because nobody has been there. */
export function growFog(fog: Fog, grid: Grid, by: Growth): Fog {
  const next = grownGrid(grid, by);
  const grow = (bits: string) => {
    let open = '';
    for (let row = 0; row < next.down; row++) {
      for (let col = 0; col < next.across; col++) {
        // The fog can have other squares than the drawing.
        const x = Math.floor(((col - by.left + 0.5) / grid.across) * fog.across);
        const y = Math.floor(((row - by.top + 0.5) / grid.down) * fog.down);
        const isInside = x >= 0 && x < fog.across && y >= 0 && y < fog.down;
        open += isInside && bits[y * fog.across + x] === '1' ? '1' : '0';
      }
    }
    return open;
  };
  const more = Object.keys(fog.more ?? {}).map((floor) => [floor, grow(bitsOn(fog, Number(floor)))]);
  return {
    ...next,
    open: grow(fog.open),
    ...(more.length > 0 && { more: Object.fromEntries(more) as Record<number, string> }),
  };
}

/** Squares added at once, so it doesn't happen with every line. */
const step = 8;
/** More would be slow to draw. Far more than a phone shows at once. */
const mostAcross = 160;

/**
 * What to add so there is room around what was drawn. `points` are its spots, also past the edge, and
 * `near` is how many squares from the edge it has to stay. Null when it fits, or can't get larger.
 */
export function roomNeeded(points: number[], grid: Grid, near: number): Growth | null {
  const by: Growth = { left: 0, top: 0, right: 0, bottom: 0 };
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [points[i] * grid.across, points[i + 1] * grid.down];
    by.left = Math.max(by.left, near - x);
    by.top = Math.max(by.top, near - y);
    by.right = Math.max(by.right, x + near - grid.across);
    by.bottom = Math.max(by.bottom, y + near - grid.down);
  }
  const whole = (missing: number) => (missing > 0 ? Math.ceil(missing / step) * step : 0);
  const next = {
    left: whole(by.left),
    top: whole(by.top),
    right: whole(by.right),
    bottom: whole(by.bottom),
  };
  if (Object.values(next).every((more) => more === 0)) return null;
  const { across, down } = grownGrid(grid, next);
  return across > mostAcross || down > mostAcross ? null : next;
}

/** How far the map moves by itself towards what was added, in squares. */
const glide = 5;

/**
 * The view after a map grew: `still` keeps everything where it is on the screen, and `next` shows some
 * of what was added. `fits` says how large the whole map is drawn, before and after.
 */
export function followGrowth(
  view: MapView,
  before: Canvas | null,
  after: Canvas,
  fits: { before: number; after: number },
): { still: MapView; next: MapView } {
  const old = before ?? { ...after, across: after.wide, down: after.tall, left: 0, top: 0 };
  const [left, top] = [after.left - old.left, after.top - old.top];
  const [right, bottom] = [after.across - old.across - left, after.down - old.down - top];
  const [x, y] = [view.x * old.across + left, view.y * old.down + top];
  const towards = (less: number, more: number) => Math.min(more, glide) - Math.min(less, glide);
  const zoom = (view.zoom * fits.before) / fits.after;
  return {
    still: { x: x / after.across, y: y / after.down, zoom },
    next: {
      x: (x + towards(left, right)) / after.across,
      y: (y + towards(top, bottom)) / after.down,
      zoom,
    },
  };
}
