/** The rules for counting, and for a reminder at a number. */

import { ValidationError } from '@/domain/basics/errors';

/** A missing count means it isn't a counter. A missing target means the total is unknown. */
export type Counter = {
  count: number | null;
  target: number | null;
  step: number;
  unit: string | null;
  /** Finish it when the target is reached, and reopen it when it drops below. */
  autoFinish: boolean;
};

export const noCounter: Counter = { count: null, target: null, step: 1, unit: null, autoFinish: false };

const most = 1_000_000_000;

/**
 * A whole number from what was typed. `normalize` turns the wide digits of a Japanese keyboard into usual
 * ones.
 */
function whole(typed: string, what: string): number {
  const text = typed.normalize('NFKC').trim();
  const value = Number(text);
  if (!/^\d+$/.test(text) || value > most) {
    throw new ValidationError(`Write the ${what} as a whole number, 0 or more.`);
  }
  return value;
}

export const parseCount = (typed: string) => (typed.trim() ? whole(typed, 'count') : 0);

/** Empty or "?" means nobody knows yet. */
export function parseTarget(typed: string): number | null {
  if (!typed.trim() || typed.trim() === '?') return null;
  const target = whole(typed, 'total');
  if (target === 0)
    throw new ValidationError('The total has to be 1 or more. Leave it empty if you don’t know.');
  return target;
}

export function parseStep(typed: string): number {
  const step = typed.trim() ? whole(typed, 'step') : 1;
  if (step === 0) throw new ValidationError('Each tap has to add 1 or more.');
  return step;
}

/**
 * The last check before a count is saved. Without a count there is no counter, whatever else is filled in.
 */
export function checkCounter(counter: Counter): Counter {
  const valid = (value: number, least: number) => Number.isInteger(value) && value >= least && value <= most;
  const { count, target, step } = counter;
  if (count === null) return noCounter;
  if (!valid(count, 0) || (target !== null && !valid(target, 1)) || !valid(step, 1)) {
    throw new ValidationError('That count isn’t a whole number.');
  }
  return { ...counter, unit: counter.unit?.trim().slice(0, 40) || null };
}

/** "17", "17 of 100" or "22 of 20 spiders". Going past the target is kept, never hidden. */
export const describeCount = ({ count, target, unit }: Counter) =>
  `${count ?? 0}${target === null ? '' : ` of ${target}`}${unit ? ` ${unit}` : ''}`;

/** Speaks up once when the count gets to `at`. `text` is a to-do to add then, if there is one. */
export type ReminderDetails = {
  id: string | null;
  at: number;
  text: string | null;
  /** Sets one that already spoke up again. */
  again?: boolean;
};
export type Reminder = ReminderDetails & { id: string; reachedAt: string | null };

export type TypedReminder = { id: string | null; at: string; text: string; again?: boolean };

export function parseReminder({ id, at, text, again }: TypedReminder): ReminderDetails {
  const count = whole(at, 'reminder');
  if (count === 0) throw new ValidationError('A reminder has to be at 1 or more.');
  return { id, at: count, text: text.trim().slice(0, 500) || null, again };
}

/** The ones this change went past. Going down and up again never repeats one. */
export const crossed = <T extends { at: number; reachedAt: string | null }>(
  reminders: T[],
  before: number,
  after: number,
) => reminders.filter(({ at, reachedAt }) => !reachedAt && before < at && after >= at);

/** The next one coming up. */
export const nextReminder = (reminders: Reminder[], count: number) =>
  reminders.filter(({ at, reachedAt }) => !reachedAt && at > count).sort((a, b) => a.at - b.at)[0] ?? null;

/** From 0 to 1, or null when the total is unknown. */
export const fraction = ({ count, target }: Counter) =>
  count === null || target === null ? null : Math.min(count / target, 1);

/**
 * Whether changing the count finishes or reopens it. Only what was finished
 * automatically is reopened, so the player's own tick stays.
 */
export function afterCount(
  counter: Counter,
  state: { done: boolean; finishedItself: boolean },
): { done: boolean; finishedItself: boolean } {
  const { count, target, autoFinish } = counter;
  const reached = autoFinish && count !== null && target !== null && count >= target;
  if (reached && !state.done) return { done: true, finishedItself: true };
  if (!reached && state.done && state.finishedItself) return { done: false, finishedItself: false };
  return state;
}
