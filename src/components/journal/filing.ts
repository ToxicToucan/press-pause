/** Turns a loose note into a character or a place. */

import { ValidationError } from '@/domain/basics/errors';
import { blankPerson, findPerson } from '@/domain/world/person';
import type { Journal } from '@/storage/journal';

import { openPerson, openPlace } from './game-routes';

type Named = { name: string; about: string | null; place?: string | null; placeId?: string | null };
/** What happened, how to take it back, and how to look at it. */
export type Filed = { message: string; undo: () => Promise<unknown>; open: () => void };

/** Files something that was written down as a character. Two with one name would be a mix-up. */
export async function fileCharacter(
  journal: Journal,
  gameId: string,
  input: Named,
): Promise<Filed & { id: string }> {
  const { name, about, place, placeId = null } = input;
  const known = findPerson(await journal.people.list(gameId), name);
  if (known) throw new ValidationError(`${known.name} is already in Characters.`);
  const added = await journal.people.add(gameId, {
    ...blankPerson,
    name,
    description: about,
    place: place ?? undefined,
    placeId,
  });
  return {
    id: added,
    message: `Added ${name} to Characters`,
    undo: () => journal.people.remove(added),
    open: () => openPerson(gameId, added),
  };
}

/**
 * Files something as a place. Like every way of filing, it gives back what to say, how to undo it and how
 * to open it.
 */
export async function filePlace(
  journal: Journal,
  gameId: string,
  input: Named,
): Promise<Filed & { id: string }> {
  const { name, about, placeId = null } = input;
  const added = await journal.places.add(gameId, { name, notes: about, parentId: placeId });
  return {
    id: added,
    message: `Added ${name} to Places`,
    undo: () => journal.places.remove(added),
    open: () => openPlace(gameId, added),
  };
}
