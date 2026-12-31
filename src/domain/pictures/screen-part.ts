/** The math of boxes drawn on a picture. */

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

/** How the picture lies in the room there is: its scale, and where its left top corner is. */
type Lying = { scale: number; left: number; top: number };
/** How far the player zoomed in, and the point of the picture in the middle. */
export type Look = { zoom: number; x: number; y: number };
const mostZoom = 6;
/** Room around the whole picture, so a finger reaches the corners of a box at its edge. */
const edge = 14;
export const wholePicture = (picture: Size): Look => ({
  zoom: 1,
  x: picture.width / 2,
  y: picture.height / 2,
});

/** Where a picture lies on the screen, for how far it is zoomed in and which spot the player looks at. */
export function lyingIn(room: Size, picture: Size, { zoom, x, y }: Look): Lying {
  const fits = (space: number, length: number) => Math.max(1, space - edge * 2) / length;
  const scale = Math.min(fits(room.width, picture.width), fits(room.height, picture.height)) * zoom;
  // It never leaves room at one side while it goes on at the other.
  const start = (space: number, length: number, middle: number) =>
    length <= space ? (space - length) / 2 : Math.min(0, Math.max(space - length, space / 2 - middle));
  return {
    scale,
    left: start(room.width, picture.width * scale, x * scale),
    top: start(room.height, picture.height * scale, y * scale),
  };
}

type Fingers = Point & { apart: number };
/** Two fingers move and zoom the picture. What was between them stays there. */
export function zoomed(room: Size, picture: Size, look: Look, from: Fingers, to: Fingers): Look {
  const zoom = Math.min(
    mostZoom,
    Math.max(1, from.apart > 0 ? (look.zoom * to.apart) / from.apart : look.zoom),
  );
  const was = lyingIn(room, picture, look);
  const { scale } = lyingIn(room, picture, { ...look, zoom });
  const next = {
    zoom,
    x: (from.x - was.left) / was.scale - (to.x - room.width / 2) / scale,
    y: (from.y - was.top) / was.scale - (to.y - room.height / 2) / scale,
  };
  // Kept as it really lies, or the next move would first have to make up for what went too far.
  const lies = lyingIn(room, picture, next);
  return {
    zoom,
    x: (room.width / 2 - lies.left) / scale,
    y: (room.height / 2 - lies.top) / scale,
  };
}

/** What a finger takes hold of: a corner, the X in the fourth one, a whole box, or an empty spot. */
export type Grab =
  | { is: 'new' }
  | { is: 'box'; index: number }
  | { is: 'remove'; index: number }
  | { is: 'corner'; index: number; atRight: boolean; atBottom: boolean };

/** How far from a corner a finger may be, in points of the screen. */
const reach = 24;

/** `at` is in points of the room. The newest box is on top. */
export function grabAt(at: Point, parts: Part[], { scale, left, top }: Lying): Grab {
  const boxes = parts.map((part) => ({
    left: left + part.x * scale,
    top: top + part.y * scale,
    right: left + (part.x + part.width) * scale,
    bottom: top + (part.y + part.height) * scale,
  }));
  const near = boxes
    .flatMap((box, index) => {
      const isInside = at.x > box.left && at.x < box.right && at.y > box.top && at.y < box.bottom;
      // The middle of a small box still moves it.
      const most = isInside
        ? Math.min(reach, Math.min(box.right - box.left, box.bottom - box.top) / 3)
        : reach;
      return [false, true].flatMap((atRight) =>
        [false, true].map((atBottom) => {
          const away = Math.hypot(
            at.x - (atRight ? box.right : box.left),
            at.y - (atBottom ? box.bottom : box.top),
          );
          return { index, atRight, atBottom, away, isNear: away <= most };
        }),
      );
    })
    .filter(({ isNear }) => isNear)
    .sort((a, b) => a.away - b.away || b.index - a.index)[0];
  if (near) {
    const { index, atRight, atBottom } = near;
    return atRight && !atBottom ? { is: 'remove', index } : { is: 'corner', index, atRight, atBottom };
  }
  const index = boxes.findLastIndex(
    (box) => at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom,
  );
  return index < 0 ? { is: 'new' } : { is: 'box', index };
}

/** The boxes after the finger went from one point of the room to another. */
export function dragged(
  grab: Grab,
  from: Point,
  to: Point,
  parts: Part[],
  lying: Lying,
  picture: Size,
): Part[] {
  const { scale, left, top } = lying;
  const shown = { width: picture.width * scale, height: picture.height * scale };
  const on = ({ x, y }: Point) => ({ x: x - left, y: y - top });
  if (grab.is === 'new') {
    const box = boxBetween(on(from), on(to), shown, picture);
    return box ? [...parts, box] : parts;
  }
  const part = parts[grab.index];
  if (!part || grab.is === 'remove') return parts;
  const change = (next: Part) => parts.map((other, index) => (index === grab.index ? next : other));
  if (grab.is === 'box') {
    const within = (value: number, most: number) => Math.round(Math.min(Math.max(value, 0), most));
    return change({
      ...part,
      x: within(part.x + (to.x - from.x) / scale, picture.width - part.width),
      y: within(part.y + (to.y - from.y) / scale, picture.height - part.height),
    });
  }
  // The corner across from it stays where it is.
  const still = {
    x: (grab.atRight ? part.x : part.x + part.width) * scale,
    y: (grab.atBottom ? part.y : part.y + part.height) * scale,
  };
  const corner = {
    x: (grab.atRight ? part.x + part.width : part.x) * scale + to.x - from.x,
    y: (grab.atBottom ? part.y + part.height : part.y) * scale + to.y - from.y,
  };
  const box = boxBetween(still, corner, shown, picture);
  return box ? change(box) : parts;
}

/**
 * Makes a part of the screen from shares, such as the right half. It is given in dots of the picture, which
 * is what cutting needs.
 */
const half = (x: number, y: number, width: number, height: number) => (size: Size) => ({
  x: Math.round(size.width * x),
  y: Math.round(size.height * y),
  width: Math.round(size.width * width),
  height: Math.round(size.height * height),
});

/** For VoiceOver, which can't drag a box. */
export const partsToPick = {
  left: { label: 'Add a box on the left half', of: half(0, 0, 0.5, 1) },
  right: { label: 'Add a box on the right half', of: half(0.5, 0, 0.5, 1) },
  top: { label: 'Add a box on the top half', of: half(0, 0, 1, 0.5) },
  bottom: { label: 'Add a box on the bottom half', of: half(0, 0.5, 1, 0.5) },
};
