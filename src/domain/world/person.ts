/** What a character or a group is, and the rules for what can be saved. */

import { ValidationError } from '@/domain/basics/errors';
import { sameName } from './place';

export const personKinds = { person: 'Person', group: 'Group' } as const;
export type PersonKind = keyof typeof personKinds;

/** Only what the player calls them is needed. */
export type PersonDetails = {
  kind: PersonKind;
  name: string;
  officialName: string | null;
  /** Other names, any of which finds them. */
  aliases: string[];
  description: string | null;
  affiliation: string | null;
  /** In the player's words, such as "Friendly" or "Gone since the fire". */
  status: string | null;
  firstMet: string | null;
  lastSeen: string | null;
  placeId: string | null;
  notes: string | null;
  /** The groups they are in now. */
  groupIds: string[];
};

export type Person = PersonDetails & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  /** A picture code, such as photo:<id>@x,y,zoom. */
  portrait: string | null;
  /** Groups they were in before. */
  formerGroupIds: string[];
  createdAt: string;
  updatedAt: string;
};

export const blankPerson: PersonDetails = {
  kind: 'person',
  name: '',
  officialName: null,
  aliases: [],
  description: null,
  affiliation: null,
  status: null,
  firstMet: null,
  lastSeen: null,
  placeId: null,
  notes: null,
  groupIds: [],
};

/** A list of names as it is saved. */
export const readList = (json: string): string[] => {
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
};

/** Other names something goes by, each one once. */
export function parseAliases(typed: string[]): string[] {
  const aliases = [...new Set(typed.map((alias) => alias.trim()).filter(Boolean))];
  if (aliases.some((alias) => Array.from(alias).length > 200)) {
    throw new ValidationError('Keep the other names under 200 characters.');
  }
  return aliases;
}

/** Checks a character or a group before it is saved. */
export function parsePersonDetails(input: PersonDetails): PersonDetails {
  const short = (text: string | null, what: string, limit = 200) => {
    const trimmed = text?.trim() || null;
    if (trimmed && Array.from(trimmed).length > limit) {
      throw new ValidationError(`Keep the ${what} under ${limit.toLocaleString('en')} characters.`);
    }
    return trimmed;
  };
  const name = short(input.name, 'name');
  if (!name) throw new ValidationError('Give them a name. A nickname is fine.');
  return {
    ...input,
    name,
    aliases: parseAliases(input.aliases),
    officialName: short(input.officialName, 'official name'),
    description: short(input.description, 'description', 5_000),
    affiliation: short(input.affiliation, 'side'),
    status: short(input.status, 'status'),
    firstMet: short(input.firstMet, 'first meeting', 1_000),
    lastSeen: short(input.lastSeen, 'last meeting', 1_000),
    notes: short(input.notes, 'notes', 20_000),
    // Groups inside groups would need rules nobody asked for.
    groupIds: input.kind === 'person' ? [...new Set(input.groupIds)] : [],
  };
}

/** Ignores case, accents and letter width. */
export const fold = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Without signs too, so "kings field" finds King's Field and "spiderman" finds Spider-Man. */
export const bare = (text: string) => fold(text).replace(/[^\p{L}\p{N}\s]/gu, '');

/** Any name they go by. */
export const namesOf = ({ name, officialName, aliases }: PersonDetails) =>
  [name, officialName, ...aliases].filter((text): text is string => Boolean(text));

export const searchPeople = <T extends PersonDetails>(people: T[], typed: string): T[] =>
  people.filter((person) => namesOf(person).some((name) => fold(name).includes(fold(typed))));

export const findPerson = <T extends PersonDetails>(people: T[], typed: string): T | undefined =>
  people.find((person) => namesOf(person).some((name) => sameName(name, typed)));
