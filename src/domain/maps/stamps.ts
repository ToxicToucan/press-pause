/** The stamps for maps, and the states of a door. */

import { gridOf, stampReach, type Drawing, type Shape } from './drawing';
import { floorOf, withFloor } from './floors';
import { isExplored } from './fog';
import { sheetSize, type GameMap, type Spot } from './map';

/** The marks for a map, one tap each. The words are said out loud and never drawn. */
export const stamps = {
  door: 'Door',
  key: 'Key',
  item: 'Item',
  stairs: 'Stairs',
  chest: 'Chest',
  save: 'Save point',
  arrow: 'One-way arrow',
} as const;

/** In the order a tap goes through them, so one tap opens a locked door once the key is found. */
export const doors = {
  closed: 'Closed',
  blocked: 'Can’t get in',
  locked: 'Locked',
  open: 'Open',
} as const;

export type DoorState = keyof typeof doors;
export const doorStates = Object.keys(doors) as DoorState[];

export type StampIcon = keyof typeof stamps;
export type Stamp = Extract<Shape, { kind: 'stamp' }>;
export const stampIcons = Object.keys(stamps) as StampIcon[];

/** On a square or on the side between two, where doors are. */
export function stampAt(icon: StampIcon, { across, down }: Drawing, { x, y }: Spot): Stamp {
  const snap = (at: number, most: number) => Math.min(most - 0.5, Math.max(0.5, Math.round(at * 2) / 2));
  return { kind: 'stamp', icon, x: snap(x * across, across), y: snap(y * down, down) };
}

/** One saved without a state is closed. */
export const stateOf = ({ state }: Stamp): DoorState => (state && state in doors ? state : 'closed');

const nextState = (door: Stamp): DoorState =>
  doorStates[(doorStates.indexOf(stateOf(door)) + 1) % doorStates.length];

/** Where an arrow points on the map as it was drawn, clockwise from the right. */
const ways = ['right', 'down', 'left', 'up'] as const;
/** In quarter turns. */
export const arrowTurn = ({ turn }: Stamp) => (Number.isInteger(turn) ? Number(turn) & 3 : 0);

/** What it is called, such as "door, locked". */
export const nameStamp = (stamp: Stamp) =>
  stamp.icon === 'arrow'
    ? `One way, ${ways[arrowTurn(stamp)]}`
    : stamp.icon === 'door'
      ? `Door, ${doors[stateOf(stamp)].toLowerCase()}`
      : (stamps[stamp.icon] ?? 'Stamp');

/** A new stamp takes the place of one on the same spot. A door on a door changes the one that is there, and an arrow turns. */
export function withStamp(drawing: Drawing, stamp: Stamp): Drawing {
  const isOn = (shape: Shape): shape is Stamp =>
    shape.kind === 'stamp' &&
    floorOf(shape) === floorOf(stamp) &&
    Math.hypot(shape.x - stamp.x, shape.y - stamp.y) < 1;
  const old = drawing.shapes.find(isOn);
  const next =
    old?.icon !== stamp.icon
      ? stamp
      : stamp.icon === 'door'
        ? { ...old, state: nextState(old) }
        : stamp.icon === 'arrow'
          ? { ...old, turn: (arrowTurn(old) + 1) % ways.length }
          : stamp;
  return {
    ...drawing,
    shapes: [...drawing.shapes.filter((shape) => !isOn(shape)), next],
  };
}

export const setDoor = (drawing: Drawing, door: Stamp, state: DoorState): Drawing => ({
  ...drawing,
  shapes: drawing.shapes.map((shape) => (isSame(shape, door) ? { ...door, state } : shape)),
});

/** From squares to a share of the map. Stamps are kept in squares and pins in shares. */
export const spotOf = (
  { x, y, floor }: { x: number; y: number; floor?: number },
  { across, down }: Drawing,
): Spot => ({
  ...(floor !== undefined && { floor }),
  x: x / across,
  y: y / down,
});

type Stairs = {
  stamp: Stamp;
  spot: Spot;
  to: GameMap | null;
  /** Set when they lead to another floor of the same map. */
  toFloor: number | null;
};

/** The stairs a player can see, with where they lead. Nothing for a map that is gone. */
export function stairsOn(map: GameMap, maps: GameMap[]): Stairs[] {
  const { drawing, fog } = map;
  if (!drawing || map.offLayers.includes('stamps')) return [];
  return drawing.shapes.flatMap((shape) => {
    if (shape.kind !== 'stamp' || shape.icon !== 'stairs') return [];
    const spot = spotOf(shape, drawing);
    if (!isExplored(fog, spot)) return [];
    const toFloor = shape.to === map.id ? (shape.toFloor ?? null) : null;
    const other = maps.find(({ id }) => id === shape.to && id !== map.id) ?? null;
    return [{ stamp: shape, spot, to: toFloor === null ? other : map, toFloor }];
  });
}

/** The journal may have been read again since the stairs were tapped. */
export const isSame = (shape: Shape, stamp: Stamp) =>
  shape.kind === 'stamp' &&
  shape.icon === stamp.icon &&
  shape.x === stamp.x &&
  shape.y === stamp.y &&
  floorOf(shape) === floorOf(stamp);

const leadTo = (drawing: Drawing, stamp: Stamp, to: string, toFloor?: number): Drawing => ({
  ...drawing,
  shapes: drawing.shapes.map((shape) => (isSame(shape, stamp) ? { ...stamp, to, toFloor } : shape)),
});

/**
 * Leads stairs to another floor of the same map, and back. The floors lie on top of each other, so the
 * way back is on the same spot. Stairs that are there already stay the way they are.
 */
export function linkFloors(map: GameMap, stamp: Stamp, toFloor: number): Drawing | null {
  if (!map.drawing) return null;
  const drawing = leadTo(map.drawing, stamp, map.id, toFloor);
  const from = floorOf(stamp);
  const there = drawing.shapes.find(
    (shape): shape is Stamp =>
      shape.kind === 'stamp' &&
      shape.icon === 'stairs' &&
      floorOf(shape) === toFloor &&
      Math.hypot(shape.x - stamp.x, shape.y - stamp.y) <= stampReach,
  );
  if (there) return there.to ? drawing : leadTo(drawing, there, map.id, from);
  const back = withFloor<Stamp>(
    { kind: 'stamp', icon: 'stairs', x: stamp.x, y: stamp.y, to: map.id, toFloor: from },
    toFloor,
  );
  return { ...drawing, shapes: [...drawing.shapes, back] };
}

export type Redrawn = { id: string; drawing: Drawing | null };

/**
 * Leads stairs to another map, and back. The other map's only stairs without an end lead back here.
 * One that has none gets a stairs on the same spot when it is `isNew`.
 */
export function linkStairs(map: GameMap, stamp: Stamp, other: GameMap, isNew = false): Redrawn[] {
  if (!map.drawing) return [];
  const changes: Redrawn[] = [{ id: map.id, drawing: leadTo(map.drawing, stamp, other.id) }];
  if (isNew) {
    const drawing: Drawing = other.drawing ?? { ...gridOf(sheetSize), shapes: [] };
    const back = stampAt('stairs', drawing, spotOf(stamp, map.drawing));
    return [...changes, { id: other.id, drawing: withStamp(drawing, { ...back, to: map.id }) }];
  }
  const theirs = (other.drawing?.shapes ?? []).filter(
    (shape): shape is Stamp => shape.kind === 'stamp' && shape.icon === 'stairs',
  );
  const loose = theirs.filter(({ to }) => !to);
  if (other.drawing && loose.length === 1 && !theirs.some(({ to }) => to === map.id)) {
    changes.push({ id: other.id, drawing: leadTo(other.drawing, loose[0], map.id) });
  }
  return changes;
}
