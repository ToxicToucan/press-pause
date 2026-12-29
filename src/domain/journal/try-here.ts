/** Guesses which doors and notes an item could be for, by the words they share. */

import { usedFor } from './clues';
import type { Entry } from './entry';
import { floorOf } from '@/domain/maps/floors';
import type { GameMap } from '@/domain/maps/map';
import { shutDoors, type ShutDoor } from '@/domain/maps/map-words';
import { toWords } from '@/domain/writing/markdown';
import { fold } from '@/domain/world/person';

/** One thing an item could be tried on: a note, or a door on a map. */
export type TrySpot = {
  entryId: string | null;
  mapId: string | null;
  door: string | null;
};
/** The player said the item is not for that. */
export type NotHere = TrySpot & { id: string; itemId: string };

/** Words that don't say which thing is meant. */
const filler = new Set(
  (
    'a an the of for to from with without and or some something someone somewhere anything one more my your his ' +
    'her its their this that in on at by it is be i you need needs have get find use can way thing kind open opens opening door doors'
  ).split(' '),
);

const wordsIn = (text: string) =>
  fold(toWords(text))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !filler.has(word))
    // "Keys" and "key" are the same thing here.
    .map((word) =>
      word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word,
    );

/** Whether both name the same thing in at least one word. A guess, so it is only ever a suggestion. */
export function mightFit(name: string, needs: string | null | undefined): boolean {
  const own = new Set(wordsIn(name));
  return wordsIn(needs ?? '').some((word) => own.has(word));
}

/** Things a player can have. */
const isTool = ({ kind, discoveryType }: Entry) =>
  kind === 'discovery' && ['item', 'power', 'code'].includes(discoveryType ?? '');

/**
 * Its name when that isn't hidden. The name in its place would match by accident, or tell on it. A code
 * is only signs, so what it is for counts too.
 */
const nameOf = ({ text, details, discoveryType, hidden }: Entry) => {
  if (hidden.includes('text')) return null;
  return discoveryType === 'code' ? [text, details].filter(Boolean).join(' ') : text;
};

const tidy = (squares: number) => String(Number(squares.toFixed(2)));

/** A door by its place on what the map was at first, so it stays the same when the map grows. */
export const doorSpot = ({ map, door }: Pick<ShutDoor, 'map' | 'door'>): TrySpot => ({
  entryId: null,
  mapId: map.id,
  door: [door.x - (map.canvas?.left ?? 0), door.y - (map.canvas?.top ?? 0), floorOf(door)]
    .map(tidy)
    .join(','),
});

export const noteSpot = ({ id }: Pick<Entry, 'id'>): TrySpot => ({
  entryId: id,
  mapId: null,
  door: null,
});

const isSpot = (one: TrySpot, other: TrySpot) =>
  one.entryId === other.entryId && one.mapId === other.mapId && one.door === other.door;

const isWaved = (item: Entry, spot: TrySpot, notHere: NotHere[]) =>
  notHere.some((one) => one.itemId === item.id && isSpot(one, spot));

const fitsDoor = (item: Entry, shut: ShutDoor, notHere: NotHere[]) => {
  const name = nameOf(item);
  return name !== null && mightFit(name, shut.door.needs) && !isWaved(item, doorSpot(shut), notHere);
};

const fitsNote = (item: Entry, note: Entry, notHere: NotHere[]) => {
  if (note.id === item.id || note.kind !== 'discovery' || isWaved(item, noteSpot(note), notHere))
    return false;
  if (note.discoveryIds.includes(item.id)) return true;
  const name = nameOf(item);
  return name !== null && mightFit(name, note.needs);
};

/** What the player wrote down that this item, power or code may be good for. Nothing is ever opened by it. */
export function triesFor(
  item: Entry,
  all: Entry[],
  maps: GameMap[],
  notHere: NotHere[] = [],
): { doors: ShutDoor[]; notes: Entry[] } {
  if (!isTool(item)) return { doors: [], notes: [] };
  return {
    doors: shutDoors(maps).filter((shut) => fitsDoor(item, shut, notHere)),
    notes: all.filter((note) => !note.doneAt && fitsNote(item, note, notHere)),
  };
}

/** Whether the player has something that may do for this. */
export const mayOpen = (shut: ShutDoor, all: Entry[], notHere: NotHere[]) =>
  all.some((item) => isTool(item) && fitsDoor(item, shut, notHere));
export const maySolve = (note: Entry, all: Entry[], notHere: NotHere[]) =>
  all.some((item) => isTool(item) && fitsNote(item, note, notHere));

/** Linked notes that aren't in the box, such as solved ones. */
export const linkedElsewhere = (item: Entry, all: Entry[], shown: Entry[]) =>
  usedFor(item, all).filter((note) => !shown.includes(note));
