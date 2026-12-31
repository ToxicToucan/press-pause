/** The rules for collections. */

import { ValidationError } from '@/domain/basics/errors';

/** A list of games the player named, and a shelf they fill. A game can be in any number of them. */
export type Collection = { id: string; name: string; emoji: string | null; gameIds: string[] };

const maxNameLength = 60;

/** Checks the name of a collection and returns it without spaces around it. */
export function parseCollectionName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new ValidationError('Give it a name first.');
  if (Array.from(name).length > maxNameLength) {
    throw new ValidationError(`Keep the name under ${maxNameLength} characters.`);
  }
  return name;
}
