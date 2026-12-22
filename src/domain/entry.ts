import { ValidationError } from './errors';

/** Saved values. Labels can change, these can't. */
export const entryKinds = {
  note: 'Note',
  todo: 'To-do',
  discovery: 'Discovery',
} as const;
export type EntryKind = keyof typeof entryKinds;

export const discoveryTypes = {
  obstacle: 'Obstacle',
  lockedDoor: 'Locked door',
  keyItem: 'Key item',
  puzzle: 'Puzzle',
  symbol: 'Symbol',
  path: 'Unexplored path',
  treasure: 'Treasure',
  merchant: 'Merchant',
  character: 'Character',
  boss: 'Boss',
  enemy: 'Enemy',
  document: 'Document',
  mechanic: 'Mechanic',
  mystery: 'Mystery',
  secret: 'Secret',
} as const;
export type DiscoveryType = keyof typeof discoveryTypes;

/** What a player can change about an entry. Only the text is needed. */
export type EntryDetails = {
  text: string;
  details: string | null;
  place: string | null;
  discoveryType: DiscoveryType | null;
  needsReturn: boolean;
  pinned: boolean;
};

export type Entry = EntryDetails & {
  id: string;
  gameId: string;
  kind: EntryKind;
  /** The wording as first saved. Edits never touch it. */
  originalText: string;
  /** The discovery a to-do was made from. */
  sourceId: string | null;
  /** When a to-do was finished or a discovery resolved. */
  doneAt: string | null;
  createdAt: string;
  updatedAt: string;
};

const maxTextLength = 10_000;
const maxDetailsLength = 20_000;
const maxPlaceLength = 200;

function limited(input: string | null | undefined, name: string, limit: number): string {
  const text = input?.trim() ?? '';
  if (Array.from(text).length > limit) {
    throw new ValidationError(`Keep the ${name} under ${limit.toLocaleString('en')} characters.`);
  }
  return text;
}

export function parseEntryText(input: string): string {
  const text = limited(input, 'text', maxTextLength);
  if (!text) throw new ValidationError('Write something first.');
  return text;
}

export const parseEntryDetails = (input: EntryDetails): EntryDetails => ({
  text: parseEntryText(input.text),
  details: limited(input.details, 'notes', maxDetailsLength) || null,
  place: limited(input.place, 'place', maxPlaceLength) || null,
  discoveryType: input.discoveryType,
  needsReturn: input.needsReturn,
  pinned: input.pinned,
});

export const blankEntry: EntryDetails = {
  text: '',
  details: null,
  place: null,
  discoveryType: null,
  needsReturn: false,
  pinned: false,
};

/** Pinned first, then newest. Finished ones are listed apart, last finished first. */
export function sortEntries(entries: Entry[]) {
  const open = entries
    .filter(({ doneAt }) => !doneAt)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const of = (kind: EntryKind) => open.filter((entry) => entry.kind === kind);
  return {
    todos: of('todo'),
    discoveries: of('discovery'),
    notes: of('note'),
    finished: entries
      .filter(({ doneAt }) => doneAt)
      .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
  };
}

/**
 * Entries that share a lead with this one and are still open. Finishing one
 * never finishes these by itself, the player decides.
 */
export function openRelatives(entry: Entry, entries: Entry[]): Entry[] {
  return entries.filter(
    (other) => !other.doneAt && (other.id === entry.sourceId || other.sourceId === entry.id),
  );
}
