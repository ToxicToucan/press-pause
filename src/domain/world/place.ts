/** What a place is, and how places lie inside each other. */

import { inOrder } from '@/domain/basics/order';
import { ValidationError } from '@/domain/basics/errors';

/** An area, floor or room. A place inside another one has a parent. */
export type Place = {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  name: string;
  /** Other names for it, such as the one a guide uses. */
  aliases: string[];
  parentId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Without `aliases` its other names stay as they are. */
export type PlaceDetails = {
  name: string;
  aliases?: string[];
  parentId: string | null;
  notes: string | null;
};

export const pathSeparator = ' › ';

/** Ignores case, extra spaces and full or half width letters. */
export const sameName = (a: string, b: string) => foldName(a) === foldName(b);

/** One spelling for every way to write a name, for looking many of them up. */
export const foldName = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/** From the outermost place in. A missing parent is skipped, so its rooms still show. */
export function placeChain(id: string | null, places: Place[]): Place[] {
  const chain: Place[] = [];
  let next = places.find((place) => place.id === id);
  while (next && !chain.includes(next)) {
    chain.unshift(next);
    const { parentId } = next;
    next = places.find((place) => place.id === parentId);
  }
  return chain;
}

/** "Castle › Second floor › East Hall", which tells two East Halls apart. */
export const placePath = (id: string | null, places: Place[]): string | null =>
  placeChain(id, places)
    .map(({ name }) => name)
    .join(pathSeparator) || null;

/** The same, or null when the name of one of them is hidden, because the path would tell it. */
export const visiblePlacePath = (id: string | null, places: Place[]): string | null =>
  placeChain(id, places).some(({ hidden }) => hidden.includes('name')) ? null : placePath(id, places);

export const isInside = (id: string | null, parentId: string, places: Place[]) =>
  placeChain(id, places).some((place) => place.id === parentId);

/** Every place in reading order, each followed by what is inside it. */
export function placeTree(places: Place[]): { place: Place; depth: number }[] {
  return places
    .map((place) => ({ place, chain: placeChain(place.id, places) }))
    .sort((a, b) => {
      const shared = Math.min(a.chain.length, b.chain.length);
      for (let level = 0; level < shared; level++) {
        const [left, right] = [a.chain[level], b.chain[level]];
        if (left !== right) return left.name.localeCompare(right.name) || inOrder(left.id, right.id);
      }
      return a.chain.length - b.chain.length;
    })
    .map(({ place, chain }) => ({ place, depth: chain.length - 1 }));
}

/** What was typed, split into levels. "Castle > East Hall" is a room in a castle. */
export function parsePlacePath(typed: string): string[] {
  const names = typed
    .split(/[>›]/)
    .map((name) => name.trim())
    .filter(Boolean);
  names.forEach(parsePlaceName);
  return names;
}

/** Checks the name of a place. */
export function parsePlaceName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new ValidationError('Give the place a name.');
  if (Array.from(name).length > 100) throw new ValidationError('Keep place names under 100 characters.');
  return name;
}

/** Finds the place that was typed. More than one match means the player has to say which. */
export function findPlaces(names: string[], places: Place[]): Place[] {
  return places.filter((place) => {
    const chain = placeChain(place.id, places).slice(-names.length);
    return (
      chain.length === names.length &&
      chain.every(({ name, aliases }, level) =>
        [name, ...aliases].some((known) => sameName(known, names[level])),
      )
    );
  });
}
