/**
 * A drawing that belongs to a note: lines in ink on a sheet without edges. It is kept as lines and
 * not as a picture, so it stays sharp, small, and can be changed on any device.
 */

import { ValidationError } from '@/domain/basics/errors';
import { cutLine, isNearLine, thinLine } from '@/domain/basics/lines';

/** Saved words. `text` is dark on a light theme and light on a dark one. */
export const inks = {
  text: 'Ink',
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
} as const;
export type Ink = keyof typeof inks;
export const inkIds = Object.keys(inks) as Ink[];

/** How wide a pen is, in points at normal size. */
export const widths = { fine: 2, medium: 4, thick: 8 } as const;
export type Width = keyof typeof widths;
export const widthNames: Record<Width, string> = { fine: 'Fine', medium: 'Medium', thick: 'Thick' };
export const widthIds = Object.keys(widths) as Width[];
/** A marker is this many times as wide as a pen, and what is under it shows through. */
const markerTimes = 5;

export const papers = { plain: 'Plain', dots: 'Dots', lines: 'Lines' } as const;
export type Paper = keyof typeof papers;
export const paperIds = Object.keys(papers) as Paper[];
/** Between two dots or lines, in points at normal size. */
export const paperStep = 24;

export type Stroke = {
  ink: Ink;
  width: number;
  /** See-through, and under the pen. */
  marker?: true;
  /** In points at normal size, in pairs. The sheet goes on in every direction, also below zero. */
  points: number[];
};

/** Oldest first. */
export type Sketch = { paper: Paper; strokes: Stroke[] };
export type Area = { x: number; y: number; width: number; height: number };

/** One drawing of a note. */
export type NoteSketch = { id: string; entryId: string; sketch: Sketch };
export type SavedSketch = NoteSketch & { gameId: string };

/** What a note is called that is only a drawing, until the player names it. */
export const unnamedSketch = 'Drawing';

export const emptySketch: Sketch = { paper: 'dots', strokes: [] };

export type Pen = { tool: 'pen' | 'line' | 'marker'; ink: Ink; width: Width };
/**
 * A line in the pen the player has now. Its looks are written into it, so it stays the same when they pick
 * another pen.
 */
export const strokeOf = ({ tool, ink, width }: Pen, points: number[]): Stroke => ({
  ink,
  width: widths[width] * (tool === 'marker' ? markerTimes : 1),
  ...(tool === 'marker' && { marker: true }),
  points,
});

const rounded = (value: number) => Math.round(value * 10) / 10;
/** Points closer than this say nothing, on the screen. */
const closest = 1.5;
/** What nobody sees when it is gone, on the screen. */
const unseen = 0.35;

/** The line with one more point. The same list when the finger hardly moved. `zoom` is how large the sheet shows. */
export function addPoint(points: number[], x: number, y: number, zoom: number): number[] {
  const [lastX, lastY] = points.slice(-2);
  const isNear = points.length > 0 && Math.hypot(x - lastX, y - lastY) * zoom < closest;
  return isNear ? points : [...points, rounded(x), rounded(y)];
}

/** What is kept of a line once the finger lifts. */
export const finishLine = (points: number[], zoom: number) => thinLine(points, unseen / zoom);

/** Without what is under a finger. The same sketch when nothing was there. */
export function rubOut(sketch: Sketch, x: number, y: number, reach: number): Sketch {
  let isCut = false;
  const strokes = sketch.strokes.flatMap((stroke) => {
    const wide = reach + stroke.width / 2;
    if (!isNearLine(stroke.points, x, y, wide)) return [stroke];
    isCut = true;
    return cutLine(stroke.points, x, y, wide, Math.max(1, reach / 4)).map((points) => ({
      ...stroke,
      points: points.map(rounded),
    }));
  });
  return isCut ? { ...sketch, strokes } : sketch;
}

/** The part of the sheet that has something on it. Null for an empty one. */
export function inkArea({ strokes }: Sketch): Area | null {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { points, width } of strokes) {
    const half = width / 2;
    for (let i = 0; i < points.length; i += 2) {
      left = Math.min(left, points[i] - half);
      right = Math.max(right, points[i] + half);
      top = Math.min(top, points[i + 1] - half);
      bottom = Math.max(bottom, points[i + 1] + half);
    }
  }
  return strokes.length === 0 ? null : { x: left, y: top, width: right - left, height: bottom - top };
}

/** Markers lie under every pen, so writing stays easy to read. */
export const inOrder = (strokes: Stroke[]): Stroke[] => [
  ...strokes.filter(({ marker }) => marker),
  ...strokes.filter(({ marker }) => !marker),
];

/** About a thousand lines of writing. Past it, one drawing would be too large to sync. */
const mostLetters = 900_000;

/** How it is saved. */
export function writeSketch(sketch: Sketch): string {
  const saved = JSON.stringify(sketch);
  if (saved.length > mostLetters)
    throw new ValidationError('This drawing is full. Start another one in the same note.');
  return saved;
}

/**
 * Is this really a line that can be drawn? Its points are one row of x and y, so there is an even number of
 * them.
 */
function isStroke(stroke: Stroke): boolean {
  const points = stroke?.points;
  return (
    Array.isArray(points) &&
    points.length >= 2 &&
    points.length % 2 === 0 &&
    points.every(Number.isFinite) &&
    Number.isFinite(stroke.width) &&
    stroke.width > 0
  );
}

/** What can't be read is left out, so a note always opens. */
export function readSketch(saved: string): Sketch {
  try {
    const { paper, strokes } = JSON.parse(saved) as Sketch;
    if (!Array.isArray(strokes)) return emptySketch;
    return {
      paper: paper in papers ? paper : emptySketch.paper,
      // An ink from a newer app shows as the usual one.
      strokes: strokes
        .filter(isStroke)
        .map((stroke) => (stroke.ink in inks ? stroke : { ...stroke, ink: 'text' as const })),
    };
  } catch {
    return emptySketch;
  }
}

/** For VoiceOver, and wherever a drawing has no name. */
export const describeSketch = ({ strokes }: Sketch) =>
  strokes.length === 0
    ? 'Empty drawing'
    : `Drawing with ${strokes.length} ${strokes.length === 1 ? 'line' : 'lines'}`;

/** What is in the player's hand when a drawing opens. */
export type PenCase = {
  pen: Pen;
  /** For the next new sheet. */
  paper: Paper;
  /** An Apple Pencil was used on this phone. */
  hasPencil: boolean;
  /** Fingers draw as well, next to a Pencil. Without one they always do. */
  fingersDraw: boolean;
};

export const usualPenCase: PenCase = {
  pen: { tool: 'pen', ink: 'text', width: 'medium' },
  paper: emptySketch.paper,
  hasPencil: false,
  fingersDraw: false,
};

/**
 * The pen, paper and Pencil settings as they were left. Each is checked by itself, and one that isn't known
 * any more goes back to the usual one.
 */
export function readPenCase(saved: string | null): PenCase {
  try {
    const { pen, paper, hasPencil, fingersDraw } = {
      ...usualPenCase,
      ...JSON.parse(saved ?? '{}'),
    } as PenCase;
    return {
      pen: {
        tool: pen.tool === 'marker' || pen.tool === 'line' ? pen.tool : 'pen',
        ink: pen.ink in inks ? pen.ink : 'text',
        width: pen.width in widths ? pen.width : 'medium',
      },
      paper: paper in papers ? paper : emptySketch.paper,
      hasPencil: hasPencil === true,
      fingersDraw: fingersDraw === true,
    };
  } catch {
    return usualPenCase;
  }
}
