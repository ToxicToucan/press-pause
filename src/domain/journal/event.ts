/** The rules for events the player puts on a timeline: on a real day, or in the story of the game. */

import { ValidationError } from '@/domain/basics/errors';

/** What the player can write about an event. Only what happened is needed. */
export type EventDetails = {
  title: string;
  /** One emoji without variations, drawn in the theme's color. */
  icon: string;
  notes: string | null;
  /** A real day, such as 2026-12-24, 2026-12 or 2026. Null for something in the story of the game. */
  day: string | null;
  /** When it was in the story, in the game's own words, such as "Year 988". Nobody can sort these but the player. */
  storyDate: string | null;
};

/** Something that happened, in the player's own words. */
export type GameEvent = EventDetails & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  createdAt: string;
  updatedAt: string;
};

export const blankEvent: EventDetails = { title: '', icon: '📜', notes: null, day: null, storyDate: null };

export const longestTitle = 100;
export const longestDate = 60;
const longestNotes = 10_000;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Checks an event before it is saved. It has a real day or a date from the story, never both, and the real
 * day wins.
 */
export function parseEvent(input: EventDetails): EventDetails {
  const title = oneLine(input.title);
  const notes = input.notes?.trim() || null;
  const storyDate = input.day ? null : oneLine(input.storyDate ?? '') || null;
  if (!title) throw new ValidationError('Write what happened first.');
  if (Array.from(title).length > longestTitle) {
    throw new ValidationError(
      `Keep what happened under ${longestTitle} characters. The rest fits in the notes.`,
    );
  }
  if (storyDate && Array.from(storyDate).length > longestDate) {
    throw new ValidationError(`Keep the date under ${longestDate} characters.`);
  }
  if (notes && Array.from(notes).length > longestNotes) {
    throw new ValidationError(`Keep the notes under ${longestNotes.toLocaleString('en')} characters.`);
  }
  return { title, notes, storyDate, day: input.day, icon: input.icon || blankEvent.icon };
}

/** The story of the game, first to last. The storage has them in the player's order already. */
export const storyOf = (events: GameEvent[]) => events.filter(({ day }) => day === null);

/** "Year 1,012, Day 3" as the word before the first number and the numbers. Null without a number. */
function readStoryDate(date: string | null): { words: string; numbers: number[] } | null {
  const text = oneLine(date ?? '')
    .toLowerCase()
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const numbers = text.match(/\d+/g)?.map(Number);
  return numbers ? { words: text.slice(0, text.search(/\d/)).trim(), numbers } : null;
}

/** Years before some great event count down. */
const countsDown = (date: string) => /\b(bc|bce|before)\b/i.test(date);

/**
 * Compares two dates of a story number by number, such as year, month and day. A missing one counts as 0,
 * so "1998" comes before "1998, July".
 */
function compare(one: number[], other: number[]): number {
  for (let index = 0; index < Math.max(one.length, other.length); index++) {
    const difference = (one[index] ?? 0) - (other[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Where a new date belongs in the story: "Year 990" goes between Year 988 and Year 1012. It only
 * compares dates written the same way, and gives null when there is none, because then only the
 * player knows.
 */
export function placeInStory(date: string, story: Pick<EventDetails, 'storyDate'>[]): number | null {
  const own = readStoryDate(date);
  const down = countsDown(date);
  if (!own) {
    // "The great war" goes with the others that say so.
    const same = story.findLastIndex(
      ({ storyDate }) =>
        storyDate !== null && oneLine(storyDate).toLowerCase() === oneLine(date).toLowerCase(),
    );
    return same < 0 ? null : same + 1;
  }
  let first: number | null = null;
  let after: number | null = null;
  story.forEach(({ storyDate }, index) => {
    const other = readStoryDate(storyDate);
    if (!other || other.words !== own.words || countsDown(storyDate!) !== down) return;
    first ??= index;
    if (compare(other.numbers, own.numbers) * (down ? -1 : 1) <= 0) after = index + 1;
  });
  return after ?? first;
}

/** Longer dates don't fit in the round sign of a timeline. */
const longestSign = 12;

/** A story date for a round sign: "Year" over "988". Null when there is none, or when it is too long. */
export function signOfStory(date: string | null): { small: string; big: string } | null {
  if (!date) return null;
  const [, small, big] = /^(\D{0,8}?)\s*(\d{1,5})$/.exec(date) ?? [];
  if (big) return { small, big };
  return date.length > longestSign ? null : { small: date, big: '' };
}
