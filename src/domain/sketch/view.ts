/** Which part of the sheet is on the screen, and how large. The sheet has no edges. */

import { thinLine } from '@/domain/basics/lines';
import type { Size } from '@/domain/pictures/picture';

import { inkArea, type Area, type Sketch } from './sketch';

/** What spot of the sheet is in the top left corner, and how large the sheet shows. */
export type SheetView = { x: number; y: number; zoom: number };

export const zooms = { least: 0.2, most: 6 };
const clampZoom = (zoom: number) => Math.min(zooms.most, Math.max(zooms.least, zoom));

export const normalView: SheetView = { x: 0, y: 0, zoom: 1 };

type Point = { x: number; y: number };

export const toSheet = ({ x, y, zoom }: SheetView, at: Point): Point => ({
  x: x + at.x / zoom,
  y: y + at.y / zoom,
});

/** Two fingers went from `from` to `to`, and are `scale` times as far apart. What was under them stays there. */
export function moveSheet(view: SheetView, from: Point, to: Point, scale: number): SheetView {
  const zoom = clampZoom(view.zoom * scale);
  const held = toSheet(view, from);
  return { x: held.x - to.x / zoom, y: held.y - to.y / zoom, zoom };
}

/** Everything that was drawn, in the middle. Something small isn't blown up. */
export function wholeSheet(ink: Area | null, box: Size, margin: number, most = 1): SheetView {
  if (!ink) return normalView;
  const fits = Math.min(
    (box.width - margin * 2) / Math.max(1, ink.width),
    (box.height - margin * 2) / Math.max(1, ink.height),
  );
  const zoom = Math.min(most, Math.max(0.01, fits));
  return {
    x: ink.x + ink.width / 2 - box.width / 2 / zoom,
    y: ink.y + ink.height / 2 - box.height / 2 / zoom,
    zoom,
  };
}

/** How large a drawing is in a list. */
export const previewSize: Size = { width: 92, height: 72 };

/** The drawing as it is in a list, with nothing in it that is too small to be seen there. */
export function previewOf(sketch: Sketch): Sketch {
  const ink = inkArea(sketch);
  if (!ink) return sketch;
  const { zoom } = wholeSheet(ink, previewSize, 0);
  const strokes = sketch.strokes.map((stroke) => ({
    ...stroke,
    points: thinLine(stroke.points, 0.6 / zoom).map(Math.round),
  }));
  if (strokes.length <= mostInPreview) return { ...sketch, strokes };
  // A page full of writing would still be long. The largest half stays, and some of the rest from all over.
  const sizes = strokes.map((stroke) => {
    const area = inkArea({ paper: 'plain', strokes: [stroke] })!;
    return Math.hypot(area.width, area.height);
  });
  const half = mostInPreview / 2;
  const byArea = strokes.map((_, at) => at).sort((a, b) => sizes[b] - sizes[a] || a - b);
  const rest = byArea.slice(half);
  const some = Array.from({ length: half }, (_, i) => rest[Math.floor((i * rest.length) / half)]);
  const stays = new Set([...byArea.slice(0, half), ...some]);
  return { ...sketch, strokes: strokes.filter((_, at) => stays.has(at)) };
}
const mostInPreview = 250;
