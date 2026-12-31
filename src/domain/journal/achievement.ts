/** The rules for achievements the player makes up. */

import { inOrder } from '@/domain/basics/order';
import { ValidationError } from '@/domain/basics/errors';
import { titleOf } from '@/domain/writing/markdown';

import { describeCount, fraction } from './counter';
import { checklistOf, describeChecklist, type Entry } from './entry';

/** What the player can write about an achievement of their own. Only the title is needed. */
export type AchievementDetails = {
  title: string;
  /** One emoji without variations, drawn in the theme's color. */
  icon: string;
  notes: string | null;
  /** A day such as 2026-12-24. Null until the player says it is earned. */
  earnedOn: string | null;
  /** The to-do or counter it goes with. Finishing that never earns it by itself. */
  entryId: string | null;
};

/** A goal the player made up. It never stands for one from a game or a store. */
export type Achievement = AchievementDetails & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  createdAt: string;
  updatedAt: string;
};

export const blankAchievement: AchievementDetails = {
  title: '',
  icon: '🏆',
  notes: null,
  earnedOn: null,
  entryId: null,
};

export const longestTitle = 100;
const longestNotes = 10_000;

/** Checks an achievement before it is saved. Without an icon it gets the usual one. */
export function parseAchievement(input: AchievementDetails): AchievementDetails {
  const title = input.title.replace(/\s+/g, ' ').trim();
  const notes = input.notes?.trim() || null;
  if (!title) throw new ValidationError('Give it a name first.');
  if (Array.from(title).length > longestTitle) {
    throw new ValidationError(`Keep the name under ${longestTitle} characters.`);
  }
  if (notes && Array.from(notes).length > longestNotes) {
    throw new ValidationError(`Keep the notes under ${longestNotes.toLocaleString('en')} characters.`);
  }
  return { ...input, title, notes, icon: input.icon || blankAchievement.icon };
}

/** How far the linked to-do is, in words and from 0 to 1. Null as a fraction when there is nothing to count. */
export function progressOf(entry: Pick<Entry, 'text' | 'counter' | 'steps' | 'doneAt'>) {
  const checklist = checklistOf(entry.steps);
  const part = fraction(entry.counter) ?? checklist?.fraction ?? null;
  const count =
    entry.counter.count !== null ? describeCount(entry.counter) : checklist && describeChecklist(checklist);
  return {
    label: [titleOf(entry.text), count].filter(Boolean).join(': '),
    fraction: part,
    isDone: Boolean(entry.doneAt) || part === 1,
  };
}

/** Its to-do is done, so all that is left is saying so. */
const isReady = (achievement: Achievement, entries: Entry[]): boolean => {
  const entry = entries.find(({ id }) => id === achievement.entryId);
  return !achievement.earnedOn && entry !== undefined && progressOf(entry).isDone;
};

/** Ready ones first, then in the order they were written. Earned ones apart, last earned first. */
export function sortAchievements(achievements: Achievement[], entries: Entry[]) {
  const ready = new Set(achievements.filter((item) => isReady(item, entries)).map(({ id }) => id));
  return {
    open: achievements
      .filter(({ earnedOn }) => !earnedOn)
      .sort((a, b) => Number(ready.has(b.id)) - Number(ready.has(a.id)) || inOrder(a.createdAt, b.createdAt)),
    earned: achievements
      .filter(({ earnedOn }) => earnedOn)
      .sort((a, b) => inOrder(b.earnedOn!, a.earnedOn!) || inOrder(b.createdAt, a.createdAt)),
  };
}
