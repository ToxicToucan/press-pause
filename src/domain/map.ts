import type { Canvas } from './canvas';
import type { Drawing, Layer } from './drawing';
import { ValidationError } from './errors';
import type { Fog } from './fog';
import type { Size } from './picture';

/** A point on a picture, from 0 to 1 across and down. No sizes in it, so a pin stays put at any zoom. */
export type Spot = { x: number; y: number };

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
  lines: 'Lines',
  stamps: 'Stamps',
  pins: 'Pins',
  compass: 'Compass',
};

export const readLayers = (saved: string | null): OffLayer[] =>
  (saved?.split(',') ?? []).filter((id): id is OffLayer => id in mapLayers || id === 'faint');

/** Reads what `writeSpot` wrote, such as "0.25,0.5". */
export function readSpot(saved: string | null | undefined): Spot | null {
  const [x, y] = (saved ?? '').split(',').map(Number);
  return saved && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}
export const writeSpot = ({ x, y }: Spot) => [x, y].map((at) => Number(at.toFixed(4))).join();

/** A tap on the compass. */
export const turnNorth = (north: number) => (north + 45) % 360;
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

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function parseSpot({ x, y }: Spot): Spot {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ValidationError('Pick a spot on the map.');
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

export const pinsOn = (maps: GameMap[], { kind, id }: PinTarget) =>
  maps.flatMap((map) =>
    map.pins.filter(({ target }) => target.kind === kind && target.id === id).map((pin) => ({ map, pin })),
  );

/** The spot in the middle of the screen, and how much larger the map is than when all of it fits. */
export type MapView = Spot & { zoom: number };
export type MapLayout = Size & { left: number; top: number };

export const fit = (map: Size, box: Size) => Math.min(box.width / map.width, box.height / map.height);

/** Close enough to read small letters, whatever the size of the picture. */
export const mostZoomOf = (map: Size, box: Size) => clamp(1.5 / fit(map, box), 4, 12);

/**
 * Where the whole map goes on the screen. It never leaves an empty edge while it
 * is larger than the screen, except when `free`, so that any spot can be in the middle.
 */
export function placeMap(map: Size, box: Size, view: MapView, free = false): MapLayout {
  const scale = fit(map, box) * view.zoom;
  const [width, height] = [map.width * scale, map.height * scale];
  const along = (at: number, size: number, room: number) => {
    if (free) return room / 2 - at * size;
    return size <= room ? (room - size) / 2 : clamp(room / 2 - at * size, room - size, 0);
  };
  return { width, height, left: along(view.x, width, box.width), top: along(view.y, height, box.height) };
}

/** The view that a layout shows, so the next move starts from what is on the screen. */
function settle(map: Size, box: Size, view: MapView, free: boolean): MapView {
  const { left, top, width, height } = placeMap(map, box, view, free);
  return {
    x: clamp((box.width / 2 - left) / width, 0, 1),
    y: clamp((box.height / 2 - top) / height, 0, 1),
    zoom: view.zoom,
  };
}

/** Fills the screen where that isn't too close, around `focus` when there is one. */
export function startView(map: Size, box: Size, focus?: Spot): MapView {
  const fills = Math.max(box.width / map.width, box.height / map.height) / fit(map, box);
  const zoom = clamp(focus ? Math.max(fills, 2) : fills, 1, focus ? 4 : 3);
  return settle(map, box, { ...(focus ?? { x: 0.5, y: 0.5 }), zoom }, false);
}

/** The view after dragging by x and y points and pinching by `scale` around the point `at`. */
export function moveView(
  map: Size,
  box: Size,
  from: MapView,
  by: { x: number; y: number; scale: number; at?: { x: number; y: number } },
  free = false,
): MapView {
  const at = by.at ?? { x: box.width / 2, y: box.height / 2 };
  const zoom = clamp(from.zoom * by.scale, 1, mostZoomOf(map, box));
  const before = placeMap(map, box, from, free);
  const size = placeMap(map, box, { ...from, zoom }, free);
  // What is between the fingers stays between them.
  const along = (start: number, old: number, now: number, room: number, point: number, moved: number) =>
    (room / 2 - (point + moved - ((point - start) / old) * now)) / now;
  return settle(
    map,
    box,
    {
      x: along(before.left, before.width, size.width, box.width, at.x, by.x),
      y: along(before.top, before.height, size.height, box.height, at.y, by.y),
      zoom,
    },
    free,
  );
}

/** The spot under a point of the screen, or null beside the map. */
export function spotAt(
  { left, top, width, height }: MapLayout,
  point: { x: number; y: number },
): Spot | null {
  const spot = { x: (point.x - left) / width, y: (point.y - top) / height };
  return spot.x < 0 || spot.x > 1 || spot.y < 0 || spot.y > 1 ? null : spot;
}

export const pointOf = ({ left, top, width, height }: MapLayout, { x, y }: Spot) => ({
  x: left + x * width,
  y: top + y * height,
});
