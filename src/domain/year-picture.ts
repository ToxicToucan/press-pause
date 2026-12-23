import type { Game } from './game';
import { addUp, type Finish, type TimeSpent } from './numbers';

export type YearRow = {
  id: string;
  title: string;
  /** Null when nobody said how long. */
  minutes: number | null;
};

export type YearPicture = {
  year: number;
  /** Null when the player keeps time off it, or none was written down. */
  minutes: number | null;
  played: number;
  finished: number;
  /** Most played first, then the ones without a time. */
  rows: YearRow[];
};

type Input = {
  games: Game[];
  spent: TimeSpent[];
  finishes: Finish[];
  year: number;
  /** Games the player keeps off it. They count toward nothing. */
  leftOut: string[];
  hidesTime: boolean;
};

/**
 * What the picture of a year says: titles, times and counts, and never a word from the journal.
 * A game that hides how far along it is doesn't show that it was finished.
 */
export function yearPicture({ games, spent, finishes, year, leftOut, hidesTime }: Input): YearPicture {
  const shown = games.filter(({ id }) => !leftOut.includes(id));
  const secret = new Set(shown.filter(({ hidesProgress }) => hidesProgress).map(({ id }) => id));
  const visible = finishes.filter(({ gameId }) => !secret.has(gameId));
  const { minutes, most, finished } = addUp(shown, spent, visible, year);
  const timed = new Map(most.map((bar) => [bar.key, bar.minutes]));
  const inYear = new Set([
    ...spent.filter(({ at }) => new Date(at).getFullYear() === year).map(({ gameId }) => gameId),
    ...finished.map(({ game }) => game.id),
  ]);
  const rows = shown
    .filter(({ id }) => inYear.has(id))
    .map(
      ({ id, title }): YearRow => ({
        id,
        title,
        minutes: timed.get(id) ?? null,
      }),
    )
    .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0) || a.title.localeCompare(b.title));
  return {
    year,
    minutes: hidesTime || minutes === 0 ? null : minutes,
    played: rows.length,
    finished: new Set(finished.map(({ game }) => game.id)).size,
    rows: hidesTime ? rows.map((row) => ({ ...row, minutes: null })) : rows,
  };
}

/** Rounded down, because a picture has room for one number. */
export const describeHours = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${(minutes < 600 ? Math.floor(minutes / 6) / 10 : Math.floor(minutes / 60)).toLocaleString('en')} h`;

/** Letters such as Japanese and emoji are twice as wide. */
const widthOf = (letter: string) =>
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u.test(
    letter,
  )
    ? 2
    : 1;

/** How much room text takes, in ordinary letters. */
export const textWidth = (text: string) => Array.from(text).reduce((sum, letter) => sum + widthOf(letter), 0);

/** Cuts a title to what fits on one line, because a picture can't wrap. */
export function fitTitle(title: string, room: number): string {
  const letters = Array.from(title.replace(/\s+/g, ' ').trim());
  if (textWidth(letters.join('')) <= room) return letters.join('');
  let used = 1;
  let text = '';
  for (const letter of letters) {
    used += widthOf(letter);
    if (used > room) break;
    text += letter;
  }
  return `${text.trimEnd()}…`;
}
