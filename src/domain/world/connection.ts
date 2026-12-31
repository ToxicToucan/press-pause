/** What two characters can be to each other, in words. */

import { ValidationError } from '@/domain/basics/errors';

/** What two characters or groups are to each other. The keys are saved, so never rename one. */
export const connectionKinds = {
  family: { label: 'Family', color: 'text', points: false },
  ally: { label: 'Ally', color: 'green', points: false },
  enemy: { label: 'Enemy', color: 'red', points: false },
  love: { label: 'Love', color: 'purple', points: false },
  member: { label: 'Belongs to', color: 'blue', points: true },
  loyal: { label: 'Loyal to', color: 'blue', points: true },
  suspects: { label: 'Suspects', color: 'yellow', points: true },
  other: { label: 'Something else', color: 'text', points: false },
} as const satisfies Record<string, { label: string; color: StringColor; points: boolean }>;
export type ConnectionKind = keyof typeof connectionKinds;

export const certainties = {
  known: 'I know this',
  suspected: 'I suspect it',
  theory: 'Just a theory',
} as const;
export type Certainty = keyof typeof certainties;

export const stringColors = {
  text: 'Plain',
  green: 'Green',
  red: 'Red',
  yellow: 'Yellow',
  blue: 'Blue',
  purple: 'Purple',
} as const;
export type StringColor = keyof typeof stringColors;

export type ConnectionDetails = {
  fromId: string;
  toId: string;
  kind: ConnectionKind;
  /** The player's own words, such as "Owes her money". They replace the kind. */
  label: string | null;
  /** An arrow from the first to the second. */
  points: boolean;
  certainty: Certainty;
  /** It was true once. */
  isOver: boolean;
  /** Null goes by the kind. */
  color: StringColor | null;
  notes: string | null;
  /** The notes and discoveries that show it. */
  entryIds: string[];
};

export type Connection = ConnectionDetails & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. With `all` it has no ends. */
  hidden: string[];
  createdAt: string;
  updatedAt: string;
};

export const blankConnection: ConnectionDetails = {
  fromId: '',
  toId: '',
  kind: 'family',
  label: null,
  points: false,
  certainty: 'known',
  isOver: false,
  color: null,
  notes: null,
  entryIds: [],
};

const oneOf = <T extends string>(list: Record<T, unknown>, value: string, fallback: T): T =>
  Object.hasOwn(list, value) ? (value as T) : fallback;

/** A later version of the app may have saved a word this one doesn't know. */
export const toKind = (saved: string) => oneOf<ConnectionKind>(connectionKinds, saved, 'other');
export const toCertainty = (saved: string) => oneOf<Certainty>(certainties, saved, 'suspected');
export const toColor = (saved: string | null) =>
  saved === null ? null : oneOf<StringColor>(stringColors, saved, 'text');

/** Checks a connection between two people before it is saved. The same note linked twice is kept once. */
export function parseConnection(input: ConnectionDetails): ConnectionDetails {
  if (!input.fromId || !input.toId) throw new ValidationError('Pick who is on both ends.');
  if (input.fromId === input.toId) throw new ValidationError("Someone can't be connected to themselves.");
  const label = input.label?.trim().replace(/\s+/g, ' ') || null;
  if (label && Array.from(label).length > 60) {
    throw new ValidationError('Keep the words on the string under 60 characters. Notes have more room.');
  }
  const notes = input.notes?.trim() || null;
  if (notes && Array.from(notes).length > 20_000) {
    throw new ValidationError('Keep the notes under 20,000 characters.');
  }
  return { ...input, label, notes, entryIds: [...new Set(input.entryIds)] };
}

/** What it is, without how sure the player is. */
export const wordsOf = ({ kind, label }: Pick<ConnectionDetails, 'kind' | 'label'>) =>
  label ?? (kind === 'other' ? 'Connected' : connectionKinds[kind].label);

type Said = Pick<ConnectionDetails, 'kind' | 'label' | 'certainty' | 'isOver'>;

/** Short, for the string itself. The words say what the drawing of the line says. */
export function stringLabel(connection: Said): string {
  const words = `${connection.isOver ? 'Was: ' : ''}${wordsOf(connection)}`;
  if (connection.certainty === 'theory') return `Theory: ${words}`;
  return connection.certainty === 'suspected' ? `${words}?` : words;
}

/** The same in full, for lists and VoiceOver. */
export const describeConnection = (connection: Said): string =>
  [
    wordsOf(connection),
    connection.isOver && 'not anymore',
    { known: null, suspected: 'suspected', theory: 'a theory' }[connection.certainty],
  ]
    .filter(Boolean)
    .join(', ');

export const colorOf = ({ kind, color }: Pick<ConnectionDetails, 'kind' | 'color'>): StringColor =>
  color ?? connectionKinds[kind].color;

export const touches = ({ fromId, toId }: Pick<ConnectionDetails, 'fromId' | 'toId'>, personId: string) =>
  personId !== '' && (fromId === personId || toId === personId);

/** The one at the other end. */
export const otherEnd = ({ fromId, toId }: Pick<ConnectionDetails, 'fromId' | 'toId'>, personId: string) =>
  fromId === personId ? toId : fromId;

const sameEnds = (
  a: Pick<ConnectionDetails, 'fromId' | 'toId'>,
  b: Pick<ConnectionDetails, 'fromId' | 'toId'>,
) => touches(a, b.fromId) && touches(a, b.toId) && b.fromId !== b.toId;

/** One that says the same about the same two, for a warning before it is written twice. */
export const twinOf = <T extends ConnectionDetails>(written: ConnectionDetails, all: T[]): T | undefined =>
  all.find(
    (other) => sameEnds(other, written) && wordsOf(other).toLowerCase() === wordsOf(written).toLowerCase(),
  );
