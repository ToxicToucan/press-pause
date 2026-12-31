/** What a note or a to-do is, and the rules for what can be saved. */

import { inOrder } from '@/domain/basics/order';
import { ValidationError } from '@/domain/basics/errors';
import { parseAliases } from '@/domain/world/person';
import { toWords } from '@/domain/writing/markdown';

import type { Clue, Stage } from './clues';
import { noCounter, type Counter, type Reminder, type ReminderDetails } from './counter';
import { canSolve, isFact } from './note-categories';
import type { EntryKind, DiscoveryType } from './entry-kinds';

/** What a player can change about an entry. Only the text is needed. */
export type EntryDetails = {
  text: string;
  /** Other names for an item, such as the one a guide uses. */
  aliases: string[];
  details: string | null;
  /** As typed when writing, and the full path when reading. */
  place: string | null;
  /** The place that was picked. Null when it was typed instead. */
  placeId: string | null;
  /** Everywhere else it is about. */
  otherPlaceIds: string[];
  /** Notes a to-do is about, besides the one it was made from. For a mystery, the things it needs. */
  discoveryIds: string[];
  personIds: string[];
  discoveryType: DiscoveryType | null;
  /** The player's own tab it is filed in. */
  tabId: string | null;
  needsReturn: boolean;
  /** How far along a discovery is. */
  stage: Stage | null;
  /** What a discovery needs, such as a key. Items it needs are in `discoveryIds`. */
  needs: string | null;
  clues: Clue[];
  /** How it turned out. The theories stay as they were. */
  solution: string | null;
  pinned: boolean;
  /** Only to-dos count. */
  counter: Counter;
  reminders: ReminderDetails[];
  /** The to-dos that make this one a checklist, in order. */
  steps: StepDetails[];
};

export type StepDetails = { id: string | null; text: string; optional: boolean };
export type Step = StepDetails & { id: string; doneAt: string | null };

/** What a change to a count can move, kept together so undo restores all of it. */
export type Progress = {
  counter: Counter;
  doneAt: string | null;
  /** True when reaching the target or the last step finished it, rather than the player. */
  finishedItself: boolean;
  reminders: Reminder[];
};

export type Entry = Omit<EntryDetails, 'reminders' | 'steps'> &
  Progress & {
    steps: Step[];
    /** Parts the player hid, which the rest leaves out. */
    hidden: string[];
    /** The checklist this is a step of. */
    parentId: string | null;
    optional: boolean;
    /** Since when a to-do is one of the player's goals. Null for every other one. */
    goalAt: string | null;
    /** Its place in its folder, or in its checklist for a step. 0 until the player moves it, and those come first. */
    position: number;
    id: string;
    gameId: string;
    kind: EntryKind;
    /** The wording as first saved. Edits never touch it. */
    originalText: string;
    /** The note a to-do was made from. For a note, what it was written about, such as what a pin stands for. */
    sourceId: string | null;
    createdAt: string;
    updatedAt: string;
  };

/** What it says without its signs. In a code every sign counts, such as the stars of 4*7*2. */
export const wordsOf = ({ text, discoveryType }: Pick<Entry, 'text' | 'discoveryType'>) =>
  discoveryType === 'code' ? text : toWords(text);

/** Room for a whole guide in one note. */
const maxTextLength = 50_000;
const maxDetailsLength = 20_000;
const maxPlaceLength = 500;
const maxClueLength = 2_000;

/**
 * Text without spaces around it, refused when it is too long. The message names the field, so the player
 * knows which one to shorten.
 */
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

/**
 * Trip of a note, stop 4 of 7: the rules. Checks everything before it is saved. Spaces at the ends go, and
 * empty texts become null. What is wrong is thrown as a `ValidationError`, and the form shows its words.
 */
export const parseEntryDetails = (input: EntryDetails): EntryDetails => ({
  text: parseEntryText(input.text),
  aliases: parseAliases(input.aliases),
  details: limited(input.details, 'notes', maxDetailsLength) || null,
  place: limited(input.place, 'place', maxPlaceLength) || null,
  placeId: input.placeId,
  otherPlaceIds: input.otherPlaceIds,
  discoveryIds: input.discoveryIds,
  personIds: input.personIds,
  discoveryType: input.discoveryType,
  tabId: input.tabId,
  needsReturn: input.needsReturn,
  stage: input.stage,
  needs: limited(input.needs, 'words', maxPlaceLength) || null,
  clues: input.clues
    .map((clue) => ({ kind: clue.kind, text: limited(clue.text, 'words', maxClueLength) }))
    .filter(({ text }) => text),
  solution: limited(input.solution, 'words', maxDetailsLength) || null,
  pinned: input.pinned,
  counter: input.counter,
  reminders: input.reminders,
  steps: input.steps
    .map((step) => ({ ...step, text: limited(step.text, 'step', maxPlaceLength) }))
    .filter(({ text }) => text),
});

export const blankEntry: EntryDetails = {
  text: '',
  aliases: [],
  details: null,
  place: null,
  placeId: null,
  otherPlaceIds: [],
  discoveryIds: [],
  personIds: [],
  discoveryType: null,
  tabId: null,
  needsReturn: false,
  stage: null,
  needs: null,
  clues: [],
  solution: null,
  pinned: false,
  counter: noCounter,
  reminders: [],
  steps: [],
};

/**
 * The goals of a game, the oldest first. They belong to no session, so they stay until they are done.
 * During one, the goals that were finished since it `started` stay in sight too.
 */
export const goalsOf = (entries: Entry[], started?: string) =>
  entries
    .filter(({ goalAt, doneAt }) => goalAt && (!doneAt || (started !== undefined && doneAt >= started)))
    .sort((a, b) => inOrder(a.goalAt!, b.goalAt!) || inOrder(a.createdAt, b.createdAt));

/** Steps show inside their checklist, unless it isn't among these. */
function topLevel(entries: Entry[]) {
  const ids = new Set(entries.map(({ id }) => id));
  return entries.filter(({ parentId }) => !parentId || !ids.has(parentId));
}

/** For whatever leaves the app: without the ones whose words are hidden, and without the steps of those. */
export function withoutHiddenText(entries: Entry[]): Entry[] {
  const hidden = new Set(entries.filter((entry) => entry.hidden.includes('text')).map(({ id }) => id));
  return entries.filter(({ id, parentId }) => !hidden.has(id) && !(parentId && hidden.has(parentId)));
}

/** Whether a count or steps have come far enough that doing it all again means something. */
export const canStartOver = ({ kind, counter, steps }: Pick<Entry, 'kind' | 'counter' | 'steps'>) =>
  kind === 'todo' && ((counter.count ?? 0) > 0 || steps.some(({ doneAt }) => doneAt));

/** Finished steps out of the ones that count. Null when there are none, which isn't the same as 0. */
export function checklistOf(steps: Pick<Step, 'optional' | 'doneAt'>[]) {
  const counted = steps.filter(({ optional }) => !optional);
  if (counted.length === 0) return null;
  const done = counted.filter(({ doneAt }) => doneAt).length;
  return { done, total: counted.length, fraction: done / counted.length };
}

/** "2 of 3, 67%" */
export const describeChecklist = ({ done, total, fraction }: NonNullable<ReturnType<typeof checklistOf>>) =>
  `${done} of ${total}, ${Math.round(fraction * 100)}%`;

/**
 * Pinned first, then newest, and what was set aside last. Finished ones are listed apart, last finished
 * first. `byHand` is for a list with one folder in it, where the player's own order counts.
 */
export function sortEntries(every: Entry[], byHand = false) {
  const entries = topLevel(every);
  const open = entries
    .filter(({ doneAt }) => !doneAt)
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        (byHand ? a.position - b.position : 0) ||
        Number(a.stage === 'aside') - Number(b.stage === 'aside') ||
        inOrder(b.createdAt, a.createdAt),
    );
  const of = (kind: EntryKind) => open.filter((entry) => entry.kind === kind);
  return {
    todos: of('todo'),
    discoveries: of('discovery').filter((entry) => !isFact(entry)),
    /** Notes in a category that leave nothing open, such as codes. */
    facts: open.filter(isFact),
    notes: of('note'),
    finished: entries.filter(({ doneAt }) => doneAt).sort((a, b) => inOrder(b.doneAt ?? '', a.doneAt ?? '')),
  };
}

/** Every open note in one list: pinned first, then what is still to be solved, then the newest. */
export function openNotes(
  { discoveries, facts, notes }: ReturnType<typeof sortEntries>,
  byHand = false,
): Entry[] {
  const rank = (entry: Entry) => (entry.stage === 'aside' ? -1 : Number(canSolve(entry)));
  return [...discoveries, ...facts, ...notes].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      (byHand ? a.position - b.position : 0) ||
      rank(b) - rank(a) ||
      inOrder(b.createdAt, a.createdAt),
  );
}

/** True when a to-do is about this note. */
export const isFrom = ({ sourceId, discoveryIds }: Pick<Entry, 'sourceId' | 'discoveryIds'>, id: string) =>
  sourceId === id || discoveryIds.includes(id);

/** True when a note was written about this. */
export const isAbout = ({ kind, sourceId }: Pick<Entry, 'kind' | 'sourceId'>, id: string) =>
  kind !== 'todo' && sourceId === id;

/** Every place it is about, the main one first. */
export const placeIdsOf = ({ placeId, otherPlaceIds }: Pick<Entry, 'placeId' | 'otherPlaceIds'>) =>
  placeId ? [placeId, ...otherPlaceIds.filter((id) => id !== placeId)] : otherPlaceIds;

/**
 * Entries that share a lead with this one and are still open. Finishing one
 * never finishes these by itself, the player decides.
 */
export function relatedOpenEntries(entry: Entry, entries: Entry[]): Entry[] {
  // An item a door needs isn't something left to do.
  const isItem = (other: Entry) => entry.kind === 'discovery' && other.kind === 'discovery';
  // Neither is what the player wrote about it.
  const isRemark = (other: Entry) => isAbout(entry, other.id) || isAbout(other, entry.id);
  return entries.filter(
    (other) =>
      !other.doneAt &&
      !isItem(other) &&
      !isRemark(other) &&
      (isFrom(entry, other.id) || isFrom(other, entry.id)),
  );
}
