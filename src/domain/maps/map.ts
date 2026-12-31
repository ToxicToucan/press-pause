/** What a map and a pin are, and the math from a finger on the screen to a spot on the map. */

import { clamp } from '@/domain/basics/clamp';
import { ValidationError } from '@/domain/basics/errors';
import type { Size } from '@/domain/pictures/picture';

import type { Canvas } from './canvas';
import type { Drawing, Layer } from './drawing';
import type { Fog } from './fog';

/** A point on a picture, from 0 to 1 across and down. No sizes in it, so a pin stays put at any zoom. */
export type Spot = {
  x: number;
  y: number;
  /** For a map with more than one. Nothing for the first. See `floors.ts`. */
  floor?: number;
};

/** What a pin stands for. It has no words of its own, so nothing is written twice. */
export type PinTarget = { kind: 'place' | 'entry' | 'person'; id: string };

export type Pin = Spot & { id: string; target: PinTarget };

export type GameMap = {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  name: string;
  /** Empty when the map is hidden. Then the rest of it is left out too. `sheet` is one the player draws. */
  pictureId: string;
  /** Set once the map grew past the sheet or picture it started with. */
  canvas: Canvas | null;
  /** What the player drew, on an empty sheet or over the picture. */
  drawing: Drawing | null;
  /** What isn't explored yet. Null while the fog is off. */
  fog: Fog | null;
  /** Without those under the fog. */
  pins: Pin[];
  /** Where the player is. Only one map of a playthrough has it. */
  here: Spot | null;
  /** Where north is, in degrees from the top of the map. */
  north: number;
  /** How far the player turned the map on the screen, in degrees to the right. */
  turn: number;
  /** What the player doesn't want to see for now. Nothing in it is gone. */
  offLayers: OffLayer[];
  createdAt: string;
  updatedAt: string;
};

/** Everything that can be hidden on a map. The fog isn't one: it is turned on and off by itself. */
export type MapLayer = Layer | 'picture' | 'pins' | 'compass';
/** The picture can also be faint, to draw over it. Saved with the layers that are off. */
export type OffLayer = MapLayer | 'faint';
export const mapLayers: Record<MapLayer, string> = {
  picture: 'Picture',
  floors: 'Rooms',
  lines: 'Pen lines',
  stamps: 'Stamps and text',
  pins: 'Pins',
  compass: 'Compass',
};

export const readLayers = (saved: string | null): OffLayer[] =>
  (saved?.split(',') ?? []).filter((id): id is OffLayer => id in mapLayers || id === 'faint');

/** Reads what `writeSpot` wrote, such as "0.25,0.5", or "0.25,0.5,2" on floor 2. */
export function readSpot(saved: string | null | undefined): Spot | null {
  const [x, y, floor = 1] = (saved ?? '').split(',').map(Number);
  if (!saved || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  return Number.isInteger(floor) && floor !== 1 ? { x, y, floor } : { x, y };
}
export const writeSpot = ({ x, y, floor = 1 }: Spot) =>
  [...[x, y].map((at) => Number(at.toFixed(4))), ...(floor === 1 ? [] : [floor])].join();

/** Degrees from 0 to 359, whatever went in. */
export const roundTurn = (degrees: number) => ((degrees % 360) + 360) % 360;
/** One tap on a button that turns the map. Then the squares are straight again. */
export const quarter = 90;
const winds = [
  'up',
  'up and right',
  'right',
  'down and right',
  'down',
  'down and left',
  'left',
  'up and left',
];
export const describeNorth = (north: number) => `North is ${winds[Math.round(north / 45) % 8]}`;

/** In place of a picture's id, for a map that is only drawn. */
export const sheet = 'sheet';
/** A little taller than wide, as a phone is held. */
export const sheetSize: Size = { width: 1200, height: 1600 };
/** A sheet as wide and tall as the picture that was on it, so pins and lines stay where they are. */
export const sheetFor = ({ width, height }: Size) => `${sheet}:${Math.round(width)}x${Math.round(height)}`;
/** Null for a real picture. */
export function readSheet(pictureId: string | null): Size | null {
  const [found, width, height] = /^sheet(?::([1-9]\d*)x([1-9]\d*))?$/.exec(pictureId ?? '') ?? [];
  if (!found) return null;
  return width ? { width: Number(width), height: Number(height) } : sheetSize;
}

const longestName = 100;

/** A name is never needed. Without one a map is called "Map", then "Map 2". */
export function parseMapName(typed: string, taken: string[]): string {
  const name = typed.trim().replace(/\s+/g, ' ');
  if (Array.from(name).length > longestName) {
    throw new ValidationError('Keep the name under 100 characters.');
  }
  if (name) return name;
  let count = 1;
  const next = () => (count === 1 ? 'Map' : `Map ${count}`);
  while (taken.includes(next())) count++;
  return next();
}

/** The name for the drawn version of a map: "Town, drawn", then "Town, drawn 2". */
export function drawnName(name: string, taken: string[]): string {
  const base = `${Array.from(name).slice(0, 80).join('')}, drawn`;
  let count = 1;
  const next = () => (count === 1 ? base : `${base} ${count}`);
  while (taken.includes(next())) count++;
  return next();
}

/** What to look for on the web: "Lantern Hollow East Hall map". */
export function mapSearch(game: string, name: string): string {
  const place = name.replace(/[>›]/g, ' ').trim().replace(/\s+/g, ' ');
  return [game, place, /\bmap$/i.test(place) ? '' : 'map'].filter(Boolean).join(' ');
}

/** Below this the writing on a map can't be read once it is zoomed in. */
const readableSide = 700;
export const isSmallMap = ({ width, height }: Size) => Math.max(width, height) < readableSide;

export function parseSpot({ x, y, floor }: Spot): Spot {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ValidationError('Pick a spot on the map.');
  const spot = { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  return floor === undefined || floor === 1 || !Number.isInteger(floor) ? spot : { ...spot, floor };
}

export const pinsOn = (maps: GameMap[], { kind, id }: PinTarget) =>
  maps.flatMap((map) =>
    map.pins.filter(({ target }) => target.kind === kind && target.id === id).map((pin) => ({ map, pin })),
  );

/** The spot in the middle of the screen, and how much larger the map is than when all of it fits. */
export type MapView = Spot & { zoom: number; turn?: number };
/** Where the map is before it is turned, by `turn` degrees around its own middle. */
export type MapLayout = Size & { left: number; top: number; turn?: number };

type Point = { x: number; y: number };

/** Turns a point around the corner where x and y are 0. */
function rotate({ x, y }: Point, degrees = 0): Point {
  if (!degrees) return { x, y };
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** The room that something takes once it is turned. */
function turned({ width, height }: Size, degrees = 0): Size {
  if (!degrees) return { width, height };
  const [a, b] = [rotate({ x: width, y: height }, degrees), rotate({ x: width, y: -height }, degrees)];
  return {
    width: Math.max(Math.abs(a.x), Math.abs(b.x)),
    height: Math.max(Math.abs(a.y), Math.abs(b.y)),
  };
}

export function fit(map: Size, box: Size, turn?: number) {
  const { width, height } = turned(map, turn);
  return Math.min(box.width / width, box.height / height);
}

/** Close enough to read small letters, whatever the size of the picture. */
export const mostZoomOf = (map: Size, box: Size, turn?: number) => clamp(1.5 / fit(map, box, turn), 4, 12);

/**
 * Where the whole map goes on the screen. It never leaves an empty edge while it
 * is larger than the screen, except when `free`, so that any spot can be in the middle.
 */
export function placeMap(map: Size, box: Size, view: MapView, free = false): MapLayout {
  const { turn } = view;
  const scale = fit(map, box, turn) * view.zoom;
  const [width, height] = [map.width * scale, map.height * scale];
  const room = turned({ width, height }, turn);
  // How far the middle of the map is from the middle of the screen.
  const off = rotate({ x: (0.5 - view.x) * width, y: (0.5 - view.y) * height }, turn);
  const middle = (offset: number, size: number, space: number) => {
    if (free) return space / 2 + offset;
    return size <= space ? space / 2 : clamp(space / 2 + offset, space - size / 2, size / 2);
  };
  return {
    width,
    height,
    left: middle(off.x, room.width, box.width) - width / 2,
    top: middle(off.y, room.height, box.height) - height / 2,
    ...(turn && { turn }),
  };
}

/** The view that a layout shows, so the next move starts from what is on the screen. */
function settle(map: Size, box: Size, view: MapView, free: boolean): MapView {
  const { x, y } = spotUnder(placeMap(map, box, view, free), { x: box.width / 2, y: box.height / 2 });
  return { ...view, x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

/** Fills the screen where that isn't too close, around `focus` when there is one. */
export function startView(map: Size, box: Size, focus?: Spot, turn?: number): MapView {
  const { width, height } = turned(map, turn);
  const fills = Math.max(box.width / width, box.height / height) / fit(map, box, turn);
  const zoom = clamp(focus ? Math.max(fills, 2) : fills, 1, focus ? 4 : 3);
  return settle(map, box, { x: focus?.x ?? 0.5, y: focus?.y ?? 0.5, zoom, ...(turn && { turn }) }, false);
}

/** The view after dragging by x and y points and pinching by `scale` around the point `at`. */
export function moveView(
  map: Size,
  box: Size,
  from: MapView,
  by: { x: number; y: number; scale: number; at?: { x: number; y: number } },
  free = false,
): MapView {
  const middle = { x: box.width / 2, y: box.height / 2 };
  const at = by.at ?? middle;
  const { turn } = from;
  const zoom = clamp(from.zoom * by.scale, 1, mostZoomOf(map, box, turn));
  // What is between the fingers stays between them.
  const held = spotUnder(placeMap(map, box, from, free), at);
  const { width, height } = placeMap(map, box, { ...from, zoom }, free);
  const off = rotate({ x: middle.x - at.x - by.x, y: middle.y - at.y - by.y }, turn && -turn);
  return settle(map, box, { ...from, x: held.x + off.x / width, y: held.y + off.y / height, zoom }, free);
}

/** The view at another turn, around the same spot. The map keeps its size, unless all of it showed. */
export function turnView(map: Size, box: Size, view: MapView, turn: number): MapView {
  const scale = fit(map, box, view.turn) / fit(map, box, turn);
  const zoom = view.zoom <= 1 ? 1 : clamp(view.zoom * scale, 1, mostZoomOf(map, box, turn));
  return { ...view, turn, zoom };
}

/** The spot under a point of the screen. Beside the map it is below 0 or above 1. */
export function spotUnder({ left, top, width, height, turn }: MapLayout, point: Point): Point {
  const [x, y] = [left + width / 2, top + height / 2];
  const from = rotate({ x: point.x - x, y: point.y - y }, turn && -turn);
  return { x: from.x / width + 0.5, y: from.y / height + 0.5 };
}

/** The spot under a point of the screen, or null beside the map. */
export function spotAt(layout: MapLayout, point: Point): Spot | null {
  const spot = spotUnder(layout, point);
  return spot.x < 0 || spot.x > 1 || spot.y < 0 || spot.y > 1 ? null : spot;
}

export function pointOf({ left, top, width, height, turn }: MapLayout, { x, y }: Spot): Point {
  const to = rotate({ x: (x - 0.5) * width, y: (y - 0.5) * height }, turn);
  return { x: left + width / 2 + to.x, y: top + height / 2 + to.y };
}
