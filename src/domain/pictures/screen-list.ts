/** Sorts names read from a picture into new ones and ones that are there already. */

import { findKnown, isSameName, type Known, type ScreenName } from './screen-text';

/** What the journal has already. `amount` is how many, for an item. */
export type Had = Known & { amount: number | null };

/** What the player changed about one name of the list. Everything left out is as it was read. */
export type Choice = {
  ticked?: boolean;
  name?: string;
  amount?: number | null;
  /** The answer to "Is this the same one?". */
  answer?: 'same' | 'new';
};
/** By the name as it was read, so they last when the picture is read again. */
export type Choices = Record<string, Choice>;

export type ListRow = {
  key: string;
  name: string;
  amount: number | null;
  about: string | null;
  isTicked: boolean;
  /** What to look at again, in a few words. */
  hint: string | null;
  answer: 'same' | 'new' | null;
  had: Had | null;
  /** The amount it changes to. Null when nothing about it changes. */
  change: number | null;
};

type ScreenList = {
  /** The journal has one with nearly the same name, which only the player can tell apart. */
  ask: ListRow[];
  fresh: ListRow[];
  /** In the journal already. */
  known: ListRow[];
  /** Probably no names, so they wait at the end until the player ticks one. */
  others: ListRow[];
};

/** Sorts what was read into what the page asks about. */
export function listOf(names: ScreenName[], had: Had[], choices: Choices): ScreenList {
  const list: ScreenList = { ask: [], fresh: [], known: [], others: [] };
  const seen = new Set<string>();
  for (const read of names) {
    if (seen.has(read.name)) continue;
    seen.add(read.name);
    const { ticked, name = read.name, amount = read.amount, answer = null } = choices[read.name] ?? {};
    const match = findKnown(name, had);
    const known = match.is === 'new' ? null : match.known;
    const change = known && amount !== null && amount !== known.amount ? amount : null;
    const isGuess = read.isGuess && amount === read.amount;
    const row: ListRow = {
      key: read.name,
      name,
      amount,
      about: read.about,
      // A guess never changes what the player wrote by itself.
      isTicked: ticked ?? (match.is === 'same' ? change !== null && !isGuess : true),
      hint: read.isBlurry && name === read.name ? 'Check the spelling' : isGuess ? 'Check the amount' : null,
      answer: match.is === 'like' ? answer : null,
      had: known,
      change,
    };
    if (!read.isLikely && ticked === undefined) list.others.push({ ...row, isTicked: false });
    else if (match.is === 'like') list.ask.push(row);
    else if (match.is === 'same') list.known.push(row);
    else list.fresh.push(row);
  }
  return list;
}

type ToSave = {
  names: { name: string; amount: number | null; about: string | null }[];
  amounts: { id: string; amount: number }[];
  /** Questions without an answer. These are left out. */
  waiting: number;
};

/** What Save does. A name that is on the list twice is added once. */
export function toSave({ ask, fresh, known }: ScreenList): ToSave {
  const names: ToSave['names'] = [];
  for (const { name, amount, about } of [
    ...fresh.filter(({ isTicked }) => isTicked),
    ...ask.filter(({ answer }) => answer === 'new'),
  ]) {
    const twin = names.find((other) => isSameName(other.name, name));
    if (twin) twin.amount ??= amount;
    else names.push({ name, amount, about });
  }
  const amounts = new Map<string, number>();
  for (const { had, change } of [
    ...known.filter(({ isTicked }) => isTicked),
    ...ask.filter(({ answer }) => answer === 'same'),
  ]) {
    if (had && change !== null && !amounts.has(had.id)) amounts.set(had.id, change);
  }
  return {
    names,
    amounts: [...amounts].map(([id, amount]) => ({ id, amount })),
    waiting: ask.filter(({ answer }) => !answer).length,
  };
}

/** "Add 6, change 1", for the button. Null when there is nothing to save. */
export const describeSave = ({ names, amounts }: Pick<ToSave, 'names' | 'amounts'>): string | null =>
  [names.length > 0 && `Add ${names.length}`, amounts.length > 0 && `change ${amounts.length}`]
    .filter(Boolean)
    .join(', ')
    .replace(/^./, (letter) => letter.toUpperCase()) || null;
