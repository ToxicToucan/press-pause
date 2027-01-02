/** Several floors on one map. */

import { floorCells, type Drawing, type Shape } from './drawing';
import { bitsOn, isExplored, type Fog } from './fog';
import type { GameMap, Spot } from './map';

/**
 * One map can have several floors, on the same squares. What belongs to one has its number. Without a
 * number it is on floor 1, so a map with one floor never says so. 0 and below are basements.
 */
type OnFloor = { floor?: number };

export const floorOf = ({ floor }: OnFloor) => floor ?? 1;

/**
 * The same thing on another floor. Floor 1 isn't written down, so maps from before there were floors stay
 * as they are.
 */
export const withFloor = <T extends OnFloor>(thing: T, floor: number): T => {
  if (floorOf(thing) === floor) return thing;
  if (floor !== 1) return { ...thing, floor };
  const { floor: _, ...rest } = thing;
  return rest as T;
};

/** 2 is "2" and 0 is "B1", as in an elevator. */
export const nameFloor = (floor: number) => (floor > 0 ? String(floor) : `B${1 - floor}`);
export const sayFloor = (floor: number) => `Floor ${nameFloor(floor)}`;

/** The floors with something on them, from the lowest up. `also` are others that have to be there. */
export function floorsOf(drawing: Drawing | null, also: number[] = []): number[] {
  const found = new Set([...(drawing?.shapes ?? []).map(floorOf), ...also]);
  if (found.size === 0) found.add(1);
  return [...found].sort((a, b) => a - b);
}

/** All floors of a map: also those that only have a pin or the player on them. */
export const floorsOn = ({ drawing, pins, here }: Pick<GameMap, 'drawing' | 'pins' | 'here'>) =>
  floorsOf(drawing, [...pins.map(floorOf), ...(here ? [floorOf(here)] : [])]);

export const onFloor = (drawing: Drawing, floor: number): Drawing => ({
  ...drawing,
  shapes: drawing.shapes.filter((shape) => floorOf(shape) === floor),
});

/** The drawing with this in place of what was on that floor. */
export const putFloor = (drawing: Drawing, floor: number, { shapes }: Drawing): Drawing => ({
  ...drawing,
  shapes: [
    ...drawing.shapes.filter((shape) => floorOf(shape) !== floor),
    ...shapes.map((shape) => withFloor(shape, floor)),
  ],
});

/** Changes each floor by itself, so nothing on one is mistaken for something on another. */
export const eachFloor = (drawing: Drawing, change: (part: Drawing) => Drawing): Drawing =>
  floorsOf(drawing).reduce((all, floor) => putFloor(all, floor, change(onFloor(all, floor))), drawing);

/** The top floor with a room or a hallway at a spot. */
export function floorAt(drawing: Drawing | null, { x, y }: Spot): number {
  const found = (drawing?.shapes ?? []).filter((shape) =>
    floorCells(shape).some(
      ([left, top]) => left === Math.floor(x * drawing!.across) && top === Math.floor(y * drawing!.down),
    ),
  );
  return found.length > 0 ? Math.max(...found.map(floorOf)) : 1;
}

/** A floor to draw on whose number is known, when all of them are in view. */
export const workFloor = (floors: number[]) => (floors.includes(1) ? 1 : floors[0]);

/** The floor another one is drawn after: the one below, or else the one above. */
export const nextTo = (floors: number[], floor: number): number | null =>
  floors.filter((other) => other < floor).at(-1) ?? floors.find((other) => other > floor) ?? null;

/** The floors that differ between two drawings, so an undone step is never out of sight. */
export const changedFloors = (a: Drawing, b: Drawing): number[] =>
  floorsOf({ ...a, shapes: [...a.shapes, ...b.shapes] }).filter(
    (floor) => JSON.stringify(onFloor(a, floor).shapes) !== JSON.stringify(onFloor(b, floor).shapes),
  );

/** What of a drawing isn't under the fog of its own floor. */
function exploredPart(drawing: Drawing, fog: Fog): Drawing {
  const { across, down } = drawing;
  const isOpen = (x: number, y: number, floor: number) => isExplored(fog, { x, y, floor });
  const shapes = drawing.shapes.flatMap((shape): Shape[] => {
    const floor = floorOf(shape);
    if (shape.kind === 'stamp' || shape.kind === 'label') {
      return isOpen(shape.x / across, shape.y / down, floor) ? [shape] : [];
    }
    if (shape.kind === 'pen') {
      const pieces: number[][] = [[]];
      for (let i = 0; i < shape.points.length; i += 2) {
        const [x, y] = [shape.points[i], shape.points[i + 1]];
        if (isOpen(x, y, floor)) pieces.at(-1)!.push(x, y);
        else if (pieces.at(-1)!.length > 0) pieces.push([]);
      }
      return pieces.filter(({ length }) => length > 0).map((points) => ({ ...shape, points }));
    }
    const isCellOpen = ([x, y]: [number, number]) => isOpen((x + 0.5) / across, (y + 0.5) / down, floor);
    const cells = floorCells(shape);
    if (cells.every(isCellOpen)) return [shape];
    if (shape.kind !== 'path')
      return [withFloor<Shape>({ kind: 'area', cells: cells.filter(isCellOpen) }, floor)];
    const runs: [number, number][][] = [[]];
    for (const cell of cells) {
      if (isCellOpen(cell)) runs.at(-1)!.push(cell);
      else if (runs.at(-1)!.length > 0) runs.push([]);
    }
    return runs.filter(({ length }) => length > 0).map((run) => ({ ...shape, cells: run }));
  });
  return { ...drawing, shapes };
}

type Shown = Pick<GameMap, 'drawing' | 'fog' | 'here'>;

/**
 * A map with one floor in view, or all of them for null. With all of them, the fog of one floor must
 * not cover another, so what is under it is left out and only what nobody explored stays covered.
 */
export function mapOn<M extends Shown>(map: M, floor: number | null): M {
  const { drawing, fog, here } = map;
  if (floor !== null) {
    return {
      ...map,
      drawing: drawing && onFloor(drawing, floor),
      fog: fog && { across: fog.across, down: fog.down, open: bitsOn(fog, floor) },
      here: here && floorOf(here) === floor ? here : null,
    };
  }
  // Until another floor is explored, `more` says nothing about it, and all of it is covered.
  const hasMore = fog?.more || drawing?.shapes.some((shape) => floorOf(shape) !== 1);
  if (!fog || !hasMore) return map;
  const all = [fog.open, ...Object.values(fog.more ?? {})];
  const open = [...fog.open].map((_, at) => (all.some((bits) => bits[at] === '1') ? '1' : '0')).join('');
  return {
    ...map,
    drawing: drawing && exploredPart(drawing, fog),
    fog: { across: fog.across, down: fog.down, open },
  };
}

/** What can be touched at a spot: on this floor or on all, with the top one first. */
export const inReach = ({ drawing, fog }: Shown, spot: Spot, floor: number | null): Drawing | null =>
  drawing && {
    ...drawing,
    // The last one is found first.
    shapes: (floor === null ? drawing : onFloor(drawing, floor)).shapes
      .filter((shape) => isExplored(fog, { ...spot, floor: floorOf(shape) }))
      .sort((a, b) => floorOf(a) - floorOf(b)),
  };

/** How near a pin has to be to say where the player is, as a share of the map. */
const nearby = 0.12;

/** The place whose pin is nearest to the player, on the same floor, or null when none is near. */
export function placeNearHere(maps: readonly Pick<GameMap, 'pins' | 'here'>[]): string | null {
  const map = maps.find(({ here }) => here);
  if (!map?.here) return null;
  const { here, pins } = map;
  let nearest: { id: string; far: number } | null = null;
  for (const pin of pins) {
    if (pin.target.kind !== 'place' || floorOf(pin) !== floorOf(here)) continue;
    const far = Math.hypot(pin.x - here.x, pin.y - here.y);
    if (far <= nearby && far < (nearest?.far ?? Infinity)) nearest = { id: pin.target.id, far };
  }
  return nearest?.id ?? null;
}
