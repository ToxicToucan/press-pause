/** Words on a map, and what a shut door needs. */

import type { Drawing, Shape } from './drawing';
import { floorOf } from './floors';
import { isExplored } from './fog';
import type { GameMap, Spot } from './map';
import { spotOf, stateOf, type Stamp } from './stamps';

type Label = Extract<Shape, { kind: 'label' }>;

/** Longer ones would cover the map. */
export const longestLabel = 40;

/** Words on a map are found by where they are, this many squares around it. */
const beside = 0.75;

/** The label or stamp that lies closest to a spot on its floor, if it is close enough to be about it. */
function nearest<S extends Label | Stamp>(
  drawing: Drawing | null,
  { x, y, floor = 1 }: Spot,
  isKind: (shape: Shape) => shape is S,
): S | null {
  if (!drawing) return null;
  const far = (shape: S) => Math.hypot(shape.x - x * drawing.across, shape.y - y * drawing.down);
  const [found] = drawing.shapes
    .filter(isKind)
    .filter((shape) => floorOf(shape) === floor)
    .sort((a, b) => far(a) - far(b));
  return found && far(found) <= beside ? found : null;
}

export const labelAt = (drawing: Drawing | null, spot: Spot) =>
  nearest(drawing, spot, (shape): shape is Label => shape.kind === 'label');

export const doorAt = (drawing: Drawing | null, spot: Spot) =>
  nearest(drawing, spot, (shape): shape is Stamp => shape.kind === 'stamp' && shape.icon === 'door');

/** Writes at a spot, or changes what is written there. Nothing takes it away. */
export function withLabel(drawing: Drawing, spot: Spot, text: string): Drawing {
  const old = labelAt(drawing, spot);
  const words = text.trim();
  const { floor } = spot;
  const label: Label = {
    ...(floor !== undefined && { floor }),
    kind: 'label',
    text: words,
    x: old?.x ?? Number((spot.x * drawing.across).toFixed(2)),
    y: old?.y ?? Number((spot.y * drawing.down).toFixed(2)),
  };
  if (old) {
    const shapes = drawing.shapes.flatMap((shape) => (shape === old ? (words ? [label] : []) : [shape]));
    return { ...drawing, shapes };
  }
  return words ? { ...drawing, shapes: [...drawing.shapes, label] } : drawing;
}

/** What a door takes to open, in the player's words. */
export function withNeeds(drawing: Drawing, spot: Spot, needs: string): Drawing {
  const door = doorAt(drawing, spot);
  if (!door) return drawing;
  const next: Stamp = { ...door, needs: needs.trim() || undefined };
  return { ...drawing, shapes: drawing.shapes.map((shape) => (shape === door ? next : shape)) };
}

export type ShutDoor = { map: GameMap; door: Stamp; spot: Spot };

/** The doors a player still has to come back to. One under the fog isn't found yet. */
export const shutDoors = (maps: GameMap[]): ShutDoor[] =>
  maps.flatMap((map) => {
    const { drawing, fog } = map;
    if (!drawing) return [];
    return drawing.shapes.flatMap((door) => {
      if (door.kind !== 'stamp' || door.icon !== 'door') return [];
      if (stateOf(door) !== 'locked' && stateOf(door) !== 'blocked') return [];
      const spot = spotOf(door, drawing);
      return isExplored(fog, spot) ? [{ map, door, spot }] : [];
    });
  });

/** The words on a map, for places outside the app. What is under the fog stays out. */
export const labelsOn = ({ drawing, fog }: GameMap): Label[] =>
  (drawing?.shapes ?? []).filter(
    (shape): shape is Label => shape.kind === 'label' && isExplored(fog, spotOf(shape, drawing!)),
  );
