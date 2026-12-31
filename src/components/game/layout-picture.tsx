/** A small picture of a layout. */

import Svg, { Rect } from 'react-native-svg';

import type { Layout } from '@/domain/games/layouts';
import { toSections, type Section, type SectionId } from '@/domain/games/sections';
import { useTheme } from '@/theme';

const width = 60;
const height = 74;

type Shape = { x: number; y: number; w: number; h: number; fill: string };

/** A tiny page, drawn from the boxes of the layout, so it never shows anything else. */
export function LayoutPicture({ layout, shared }: { layout: Layout; shared: readonly Section[] }) {
  const { colors, status } = useTheme();
  const { textMuted: words, accent, link, panelLine, mark, done } = colors;
  const shape = (x: number, y: number, w: number, h: number, fill: string): Shape => ({ x, y, w, h, fill });
  const states = [status.playing, status.onHold, status.beaten, status.dropped];
  /** What is in each box, and how high that is. */
  const inside: Partial<Record<SectionId, [number, Shape[]]>> = {
    stops: [9, [shape(4, 1, 30, 2, words), shape(4, 5, 22, 2, accent)]],
    journal: [
      15,
      [30, 24, 32].flatMap((long, row) => [
        shape(4, 1 + row * 5, 3, 3, words),
        shape(10, 1 + row * 5, long, 2, words),
      ]),
    ],
    maps: [
      15,
      [
        shape(4, 1, 46, 12, done),
        shape(25, 1, 5, 12, link),
        shape(12, 4, 4, 4, colors.surface),
        shape(40, 7, 4, 4, colors.surface),
      ],
    ],
    photos: [12, [shape(4, 1, 13, 9, link), shape(20, 1, 13, 9, mark)]],
    guides: [10, [shape(4, 1, 7, 9, accent), shape(15, 1, 28, 2, words), shape(15, 6, 20, 2, link)]],
    links: [10, [shape(4, 1, 34, 2, link), shape(4, 6, 26, 2, link)]],
    rating: [
      14,
      [
        shape(4, 1, 46, 3, panelLine),
        shape(4, 1, 26, 3, accent),
        ...[0, 1, 2, 3].map((star) => shape(4 + star * 7, 7, 5, 5, accent)),
      ],
    ],
    status: [9, states.map(({ fill }, index) => shape(4 + index * 12, 1, 9, 6, fill))],
    details: [
      16,
      [
        shape(4, 1, 11, 13, link),
        shape(19, 1, 20, 2, words),
        shape(19, 6, 26, 2, words),
        shape(19, 11, 16, 2, words),
      ],
    ],
  };
  // From the top down: the banner, and then every box that shows, until the little page is full.
  const shapes: Shape[] = [shape(0, 0, width, 9, mark)];
  let top = 13;
  for (const { id, shown } of layout.sections === null ? shared : toSections(layout.sections)) {
    const box = shown && inside[id];
    if (!box || top > height) continue;
    const [high, parts] = box;
    shapes.push(shape(3, top, 54, high + 6, colors.surfaceRaised), shape(3, top, 54, 4, colors.line));
    shapes.push(...parts.map((part) => ({ ...part, x: part.x + 3, y: part.y + top + 6 })));
    top += high + 9;
  }
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Rect width={width} height={height} fill={colors.background} />
      {shapes.map(({ x, y, w, h, fill }, index) => (
        <Rect key={index} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </Svg>
  );
}
