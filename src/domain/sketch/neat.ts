/** Holding still at the end of a line makes it neat: straight, a circle or a box. */

import { thinLine } from '@/domain/basics/lines';

const rounded = (value: number) => Math.round(value * 10) / 10;

/** Shorter than this is a dot or a letter, and stays as it is. */
const leastSize = 24;

/** About five degrees. */
const slant = 0.09;

/** From one spot to another. Nearly level or upright is meant to be. */
export function straightLine(ax: number, ay: number, bx: number, by: number): number[] {
  if (Math.abs(by - ay) < Math.abs(bx - ax) * slant) return [ax, ay, bx, ay];
  if (Math.abs(bx - ax) < Math.abs(by - ay) * slant) return [ax, ay, ax, by];
  return [ax, ay, bx, by];
}

/** The neat shape a line was meant to be, or null when it is none. */
export function neatLine(points: readonly number[]): number[] | null {
  const count = points.length / 2;
  if (count < 2) return null;
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [width, height] = [right - left, bottom - top];
  const size = Math.hypot(width, height);
  if (size < leastSize) return null;
  const [ax, ay, bx, by] = [xs[0], ys[0], xs.at(-1)!, ys.at(-1)!];

  if (thinLine(points, size * 0.09).length === 4 && Math.hypot(bx - ax, by - ay) > size * 0.7) {
    return straightLine(ax, ay, bx, by);
  }

  const isClosed = Math.hypot(bx - ax, by - ay) < size * 0.3;
  if (!isClosed || Math.min(width, height) < size * 0.15) return null;
  const [midX, midY] = [(left + right) / 2, (top + bottom) / 2];
  // How far each point is from a round one, and from the sides of a box.
  let [offRound, offBox] = [0, 0];
  for (let i = 0; i < count; i++) {
    offRound += Math.abs(Math.hypot((xs[i] - midX) / (width / 2), (ys[i] - midY) / (height / 2)) - 1);
    offBox += Math.min(
      (xs[i] - left) / width,
      (right - xs[i]) / width,
      (ys[i] - top) / height,
      (bottom - ys[i]) / height,
    );
  }
  offRound /= count;
  // The other one counts half widths, so this has to as well.
  offBox = (offBox * 2) / count;
  if (Math.min(offRound, offBox) > 0.16) return null;
  if (offBox < offRound) return box(left, top, right, bottom);
  // Nearly as wide as tall is a circle.
  const isCircle = Math.abs(width - height) < size * 0.12;
  const across = isCircle ? (width + height) / 4 : width / 2;
  return round(midX, midY, across, isCircle ? across : height / 2);
}

const steps = 48;
const round = (x: number, y: number, across: number, down: number) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    return [rounded(x + Math.cos(angle) * across), rounded(y + Math.sin(angle) * down)];
  }).flat();

/** Each corner is there three times, or drawing it would round it off. */
const box = (left: number, top: number, right: number, bottom: number) =>
  [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
    [left, top],
  ].flatMap(([x, y]) => [x, y, x, y, x, y].map(rounded));
