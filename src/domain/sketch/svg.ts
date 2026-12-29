/** A drawing as an SVG picture, for files that leave the app. */

import { smoothPath } from '@/domain/basics/lines';

import { inkArea, inOrder, type Ink, type Sketch } from './sketch';

/** Room between the outermost line and the edge. */
const margin = 16;

export type PrintColors = { paper: string; inks: Record<Ink, string>; markerOpacity: number };

/** The whole drawing on a sheet of its own color, so it can be read on a dark page too. */
export function toSvg(sketch: Sketch, { paper, inks, markerOpacity }: PrintColors): string {
  const area = inkArea(sketch) ?? { x: 0, y: 0, width: 0, height: 0 };
  const [left, top] = [Math.floor(area.x - margin), Math.floor(area.y - margin)];
  const width = Math.ceil(area.x + area.width + margin) - left;
  const height = Math.ceil(area.y + area.height + margin) - top;
  const lines = inOrder(sketch.strokes).map(
    (stroke) =>
      `<path d="${smoothPath(stroke.points)}" stroke="${inks[stroke.ink]}" stroke-width="${stroke.width}"${
        stroke.marker ? ` stroke-opacity="${markerOpacity}"` : ''
      }/>`,
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">`,
    `<rect x="${left}" y="${top}" width="${width}" height="${height}" fill="${paper}"/>`,
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round">',
    ...lines,
    '</g></svg>',
  ].join('\n');
}
