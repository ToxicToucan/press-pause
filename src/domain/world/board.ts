/** The math of the board: where cards and strings go, and zooming. */

import type { Size } from '@/domain/pictures/picture';

/** On the board, in points at zoom 1. A card's point is its middle. */
export type BoardSpot = { x: number; y: number };
export type BoardCard = BoardSpot & { personId: string };
/** The point in the middle of the screen, and how large everything is. */
export type BoardView = BoardSpot & { zoom: number };
export type Board = { cards: BoardCard[]; view: BoardView | null };

export const cardSize = { width: 108, height: 122 };
const leastZoom = 0.35;
const mostZoom = 1.6;
/** Far enough for hundreds of cards, and near enough that nobody gets lost. */
const farthest = 6000;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const parseBoardSpot = ({ x, y }: BoardSpot): BoardSpot => ({
  x: Number.isFinite(x) ? Math.round(clamp(x, -farthest, farthest)) : 0,
  y: Number.isFinite(y) ? Math.round(clamp(y, -farthest, farthest)) : 0,
});

export const parseView = (view: BoardView): BoardView => ({
  ...parseBoardSpot(view),
  zoom: Number.isFinite(view.zoom) ? clamp(view.zoom, leastZoom, mostZoom) : 1,
});

export const toScreen = (view: BoardView, box: Size, { x, y }: BoardSpot): BoardSpot => ({
  x: box.width / 2 + (x - view.x) * view.zoom,
  y: box.height / 2 + (y - view.y) * view.zoom,
});

export const toBoard = (view: BoardView, box: Size, { x, y }: BoardSpot): BoardSpot => ({
  x: view.x + (x - box.width / 2) / view.zoom,
  y: view.y + (y - box.height / 2) / view.zoom,
});

/** The view after dragging by x and y points and pinching by `scale` around the point `at`. */
export function moveBoard(
  box: Size,
  from: BoardView,
  by: { x: number; y: number; scale: number; at?: BoardSpot },
): BoardView {
  const at = by.at ?? { x: box.width / 2, y: box.height / 2 };
  const held = toBoard(from, box, at);
  const zoom = clamp(from.zoom * by.scale, leastZoom, mostZoom);
  // What is between the fingers stays between them.
  return {
    x: clamp(held.x - (at.x + by.x - box.width / 2) / zoom, -farthest, farthest),
    y: clamp(held.y - (at.y + by.y - box.height / 2) / zoom, -farthest, farthest),
    zoom,
  };
}

/** Shows every card. A few cards are not blown up. */
export function fitBoard(cards: BoardSpot[], box: Size): BoardView {
  if (cards.length === 0) return { x: 0, y: 0, zoom: 1 };
  const [xs, ys] = [cards.map(({ x }) => x), cards.map(({ y }) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = 28;
  const zoom = Math.min(
    (box.width - room) / (right - left + cardSize.width),
    (box.height - room) / (bottom - top + cardSize.height),
  );
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    zoom: clamp(zoom, leastZoom, 1),
  };
}

const [columnWidth, rowHeight] = [188, 188];

/** The nearest spot to `near` where a card covers no other one. */
export function freeSpot(cards: BoardSpot[], near: BoardSpot): BoardSpot {
  const isFree = (spot: BoardSpot) =>
    cards.every(
      ({ x, y }) => Math.abs(x - spot.x) >= columnWidth - 30 || Math.abs(y - spot.y) >= rowHeight - 30,
    );
  const start = parseBoardSpot(near);
  for (let ring = 0; ring < 40; ring++) {
    const spots: (BoardSpot & { far: number })[] = [];
    for (let column = -ring; column <= ring; column++) {
      for (let row = -ring; row <= ring; row++) {
        if (Math.max(Math.abs(column), Math.abs(row)) !== ring) continue;
        const [x, y] = [column * columnWidth, row * rowHeight];
        spots.push({ x: start.x + x, y: start.y + y, far: Math.hypot(x, y) });
      }
    }
    const found = spots.sort((a, b) => a.far - b.far).find(isFree);
    if (found) return parseBoardSpot(found);
  }
  return start;
}

/** The card under a point of the board. The one drawn last is on top. */
export const cardAt = <T extends BoardSpot>(cards: T[], { x, y }: BoardSpot): T | undefined =>
  cards.findLast(
    (card) => Math.abs(card.x - x) <= cardSize.width / 2 && Math.abs(card.y - y) <= cardSize.height / 2,
  );

/** Where a line from the middle of a card toward a point leaves the card, with a little air. */
function edgeOf(card: BoardSpot, toward: BoardSpot): BoardSpot {
  const [dx, dy] = [toward.x - card.x, toward.y - card.y];
  if (dx === 0 && dy === 0) return card;
  const [halfWidth, halfHeight] = [cardSize.width / 2 + 4, cardSize.height / 2 + 4];
  const part = Math.min(1, halfWidth / Math.abs(dx || 1e-9), halfHeight / Math.abs(dy || 1e-9));
  return { x: card.x + dx * part, y: card.y + dy * part };
}

/** A string from one card to another. It bends around `bend`. */
export type StringShape = {
  from: BoardSpot;
  bend: BoardSpot;
  to: BoardSpot;
  middle: BoardSpot;
};

/** A string between two cards. `away` bends it, so two between the same cards don't lie on each other. */
function shapeString(from: BoardSpot, to: BoardSpot, away = 0): StringShape {
  const long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const bend = {
    x: (from.x + to.x) / 2 - ((to.y - from.y) / long) * away * 2,
    y: (from.y + to.y) / 2 + ((to.x - from.x) / long) * away * 2,
  };
  const [start, end] = [edgeOf(from, bend), edgeOf(to, bend)];
  return {
    from: start,
    bend,
    to: end,
    middle: {
      x: (start.x + 2 * bend.x + end.x) / 4,
      y: (start.y + 2 * bend.y + end.y) / 4,
    },
  };
}

type Ends = { fromId: string; toId: string };
export type ShapedString<T> = StringShape & { connection: T };

/** Every string whose two cards are on the board. Several between the same two are fanned out. */
export function shapeStrings<T extends Ends>(connections: T[], cards: BoardCard[]): ShapedString<T>[] {
  const spots = new Map(cards.map((card) => [card.personId, card]));
  const shown = connections.filter(({ fromId, toId }) => spots.has(fromId) && spots.has(toId));
  const pairOf = ({ fromId, toId }: Ends) => [fromId, toId].sort().join('/');
  return shown.map((connection) => {
    const alike = shown.filter((other) => pairOf(other) === pairOf(connection));
    const away = (alike.indexOf(connection) - (alike.length - 1) / 2) * 44;
    // The other way around bends the other way, so both would lie on each other.
    const isTurned = connection.fromId > connection.toId;
    const [from, to] = [spots.get(connection.fromId)!, spots.get(connection.toId)!];
    return { ...shapeString(from, to, isTurned ? -away : away), connection };
  });
}
