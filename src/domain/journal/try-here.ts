/** Guesses which doors and notes an item, or something that was done, could be for, by the words they share. */

import { floorOf } from '@/domain/maps/floors';
import type { GameMap } from '@/domain/maps/map';
import { shutDoors, type ShutDoor } from '@/domain/maps/map-words';
import { toWords } from '@/domain/writing/markdown';
import { fold } from '@/domain/world/person';

import { usedFor } from './clues';
import type { Entry } from './entry';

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
    'her its their this that in on at by it is be i you need needs have get find use can way thing kind open opens opening door doors ' +
    'after before when once until then beat beaten defeat defeated kill killed finish finished done go going went back ' +
    'talk talked speak meet met reach again'
  ).split(' '),
);

/** They say that something has to happen first, such as "after I beat the priest". */
const happens =
  /\b(after|when|once|until|beat|beaten|beating|defeat|defeated|defeating|kill|killed|killing|finish|finished|finishing)\b/;

/** The words that matter in a text, without fillers such as "the". */
const wordsIn = (text: string) =>
  fold(toWords(text))
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !filler.has(word))
    // "Keys" and "key" are the same thing here.
    .map((word) =>
      word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word,
    );

/** Things a player can have. */
const isTool = ({ kind, discoveryType }: Entry) =>
  kind === 'discovery' && ['item', 'power', 'code'].includes(discoveryType ?? '');

/** A finished to-do or a solved note, which may be what something else was waiting for. */
const isDone = ({ kind, doneAt }: Entry) => kind !== 'note' && doneAt !== null;

const mayHelp = (entry: Entry) => isTool(entry) || isDone(entry);

/**
 * Its name when that isn't hidden. The name in its place would match by accident, or tell on it. A code
 * is only signs, so what it is for counts too.
 */
const nameOf = ({ text, details, discoveryType, hidden, aliases }: Entry) => {
  if (hidden.includes('text')) return null;
  return [text, ...(aliases ?? []), discoveryType === 'code' && details].filter(Boolean).join(' ');
};

/** Every note is held against everything the player has, so the words of a name are taken apart only once. */
const known = new WeakMap<Entry, Set<string>>();
function wordsOfName(entry: Entry): Set<string> {
  let words = known.get(entry);
  if (!words) known.set(entry, (words = new Set(wordsIn(nameOf(entry) ?? ''))));
  return words;
}

/**
 * Whether it may be what is asked for. One word is enough for a thing. What was done is a longer text, so it
 * has to say all of it, unless the need itself is about something that has to happen.
 */
function answers(entry: Entry, needs: string | null | undefined): boolean {
  if (!needs) return false;
  const name = wordsOfName(entry);
  const asked = wordsIn(needs);
  if (isTool(entry) || happens.test(fold(needs))) return asked.some((word) => name.has(word));
  return asked.length > 0 && asked.every((word) => name.has(word));
}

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

const fitsDoor = (item: Entry, shut: ShutDoor, notHere: NotHere[]) =>
  answers(item, shut.door.needs) && !isWaved(item, doorSpot(shut), notHere);

const fitsNote = (item: Entry, note: Entry, notHere: NotHere[]) => {
  if (note.id === item.id || note.kind !== 'discovery' || isWaved(item, noteSpot(note), notHere))
    return false;
  return note.discoveryIds.includes(item.id) || answers(item, note.needs);
};

/** What the player wrote down that this item, power or code may be good for, or that what was done may have changed. Nothing is ever opened by it. */
export function triesFor(
  item: Entry,
  all: Entry[],
  maps: GameMap[],
  notHere: NotHere[] = [],
): { doors: ShutDoor[]; notes: Entry[] } {
  if (!mayHelp(item)) return { doors: [], notes: [] };
  return {
    doors: shutDoors(maps).filter((shut) => fitsDoor(item, shut, notHere)),
    notes: all.filter((note) => !note.doneAt && fitsNote(item, note, notHere)),
  };
}

/** Whether the player has something that may do for this. */
export const mayOpen = (shut: ShutDoor, all: Entry[], notHere: NotHere[]) =>
  all.some((item) => mayHelp(item) && fitsDoor(item, shut, notHere));
export const maySolve = (note: Entry, all: Entry[], notHere: NotHere[]) =>
  all.some((item) => mayHelp(item) && fitsNote(item, note, notHere));

/** Linked notes that aren't in the box, such as solved ones. */
export const linkedElsewhere = (item: Entry, all: Entry[], shown: Entry[]) =>
  usedFor(item, all).filter((note) => !shown.includes(note));
