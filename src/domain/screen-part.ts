import type { Size } from './picture';

/** A part of a picture, in its own pixels. */
export type Part = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

/** Smaller than this is a tap and no box, in points of the screen. */
const least = 16;

/** The box between two corners on a picture that is `shown` at that size. Null when it is too small. */
export function boxBetween(from: Point, to: Point, shown: Size, picture: Size): Part | null {
  const within = (value: number, most: number) => Math.min(Math.max(value, 0), most);
  const [left, right] = [from.x, to.x].map((x) => within(x, shown.width)).sort((a, b) => a - b);
  const [top, bottom] = [from.y, to.y].map((y) => within(y, shown.height)).sort((a, b) => a - b);
  if (right - left < least || bottom - top < least) return null;
  const scale = picture.width / shown.width;
  return {
    x: Math.round(left * scale),
    y: Math.round(top * scale),
    width: Math.round((right - left) * scale),
    height: Math.round((bottom - top) * scale),
  };
}

const half = (x: number, y: number, width: number, height: number) => (size: Size) => ({
  x: Math.round(size.width * x),
  y: Math.round(size.height * y),
  width: Math.round(size.width * width),
  height: Math.round(size.height * height),
});

/** For VoiceOver, which can't drag a box. */
export const partsToPick = {
  left: { label: 'Read the left half', of: half(0, 0, 0.5, 1) },
  right: { label: 'Read the right half', of: half(0.5, 0, 0.5, 1) },
  top: { label: 'Read the top half', of: half(0, 0, 1, 0.5) },
  bottom: { label: 'Read the bottom half', of: half(0, 0.5, 1, 0.5) },
};
