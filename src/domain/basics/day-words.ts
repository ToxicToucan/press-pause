/** Reads a day that was typed any way, such as "last friday" or "3/12". */

import { today, writesDayFirst } from './dates';
import { ValidationError } from './errors';

type Options = {
  /** Takes only a month or a year too, for something from long ago. */
  coarse?: boolean;
  now?: Date;
  /** Whether 3/4 is April 3. */
  dayFirst?: boolean;
};

const monthNames = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** At least three letters, so "sept" and "dec" do and "ju" doesn't. */
const startsOne = (names: string[], word: string) =>
  word.length < 3 ? -1 : names.findIndex((name) => name.startsWith(word));

const weekdayAt = (word: string) => startsOne(weekdays, word);

const daysAgo = (now: Date, days: number) =>
  today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** "Saturday, Dec 24" and "on Dec 24" say no more than "Dec 24". A weekday by itself stays. */
function onlyDate(text: string): string {
  const [first, ...rest] = text.replace(/^on /, '').split(' ');
  return rest.length > 0 && weekdayAt(first) >= 0 && /\d/.test(text)
    ? rest.join(' ')
    : [first, ...rest].join(' ');
}

const pad = (part: number) => String(part).padStart(2, '0');

/** Null when there is no such day, such as February 30. */
function makeDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isThere =
    year >= 1950 && year <= 9999 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isThere ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/** 98 is 1998, because 2098 is still to come. */
function wholeYear(typed: string, now: Date) {
  if (typed.length !== 2) return Number(typed);
  const year = 2000 + Number(typed);
  return year > now.getFullYear() ? year - 100 : year;
}

/** Without a year it is the last time that day came by, because all of this is about the past. */
function lastOne(month: number, day: number, now: Date): string | null {
  const latest = today(now);
  // February 29 can be eight years back.
  for (let year = now.getFullYear(); year > now.getFullYear() - 9; year -= 1) {
    const found = makeDay(year, month, day);
    if (found && found <= latest) return found;
  }
  return null;
}

/**
 * Tries one way to write a day after another: words, days ago, weekdays, numbers, and then names of
 * months.
 */
function read(
  text: string,
  { coarse, now = new Date(), dayFirst = writesDayFirst() }: Options,
): string | null {
  if (text === 'today') return daysAgo(now, 0);
  if (text === 'yesterday') return daysAgo(now, 1);
  const ago = /^(\d{1,3}|a) (day|week)s? ago$/.exec(text);
  if (ago) return daysAgo(now, (ago[1] === 'a' ? 1 : Number(ago[1])) * (ago[2] === 'week' ? 7 : 1));
  const weekday = weekdayAt(text.replace(/^last /, ''));
  // On a Monday, "Monday" is a week ago, or it would have been "today".
  if (weekday >= 0) return daysAgo(now, ((now.getDay() - weekday + 6) % 7) + 1);

  const numbers = /^(\d{1,4})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{1,2}))?$/.exec(text);
  if (numbers) {
    const [, first, second, third] = numbers;
    if (first.length === 4) {
      if (third) return makeDay(Number(first), Number(second), Number(third));
      const isMonth = coarse && makeDay(Number(first), Number(second), 1);
      return isMonth ? isMonth.slice(0, 7) : null;
    }
    if (first.length === 3 || third?.length === 1) return null;
    // 24/12 can only be meant one way.
    const isDayFirst = Number(first) > 12 || (dayFirst && Number(second) <= 12);
    const [month, day] = (isDayFirst ? [second, first] : [first, second]).map(Number);
    return third ? makeDay(wholeYear(third, now), month, day) : lastOne(month, day, now);
  }

  const words = text.split(' ');
  const at = words.findIndex((word) => startsOne(monthNames, word) >= 0);
  if (at < 0) return coarse && /^\d{4}$/.test(text) && makeDay(Number(text), 1, 1) ? text : null;
  const month = startsOne(monthNames, words[at]) + 1;
  const rest = words.filter((_, index) => index !== at);
  if (rest.length > 2 || !rest.every((word) => /^\d{1,4}$/.test(word))) return null;
  const year = rest.find((word) => word.length === 4);
  const day = rest.find((word) => word.length < 3);
  if (rest.length === 2) return year && day ? makeDay(Number(year), month, Number(day)) : null;
  if (day) return lastOne(month, Number(day), now);
  if (!coarse) return null;
  if (year) return makeDay(Number(year), month, 1)?.slice(0, 7) ?? null;
  return rest.length === 0 ? (lastOne(month, 1, now)?.slice(0, 7) ?? null) : null;
}

/**
 * A day the way people write one: today, last Friday, Dec 24, 24 December 2025, 12/24/2025 or
 * 2025-12-24. Empty means the player hasn't said. Throws when it can't tell.
 */
export function readDay(typed: string, options: Options = {}): string | null {
  const text = typed
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
    .replace(/\b(of|the)\b/g, ' ')
    // Dots end a short month or a spoken sentence, and stand between the numbers of a day.
    .replace(/,|\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  const found = read(onlyDate(text), options);
  if (found) return found;
  throw new ValidationError(
    options.coarse
      ? 'Write a day, a month or a year, such as Dec 24, March 2024 or 2011.'
      : 'Write a day such as yesterday, Dec 24 or 2026-12-24.',
  );
}

/** The same without an error, for what is still being typed. */
export function tryDay(typed: string, options?: Options): string | null {
  try {
    return readDay(typed, options);
  } catch {
    return null;
  }
}
