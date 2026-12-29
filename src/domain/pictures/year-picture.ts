/** What is on the picture of a year. */

import type { Game } from '@/domain/games/game';
import { busiestMonth, countBeaten, countGames, monthName, type GameYear } from '@/domain/games/year';

export type YearPicture = {
  year: number;
  /** Null when the player keeps time off it, or none was written down. */
  minutes: number | null;
  beaten: number;
  /** The month with the most games, when one stands out. */
  busiest: number | null;
  /** The last played first, as on the page. */
  games: Game[];
};

type Input = {
  list: GameYear[];
  year: number;
  /** Time with a day in that year, for each game. */
  minutes: Map<string, number>;
  /** Games the player keeps off it. They count toward nothing. */
  leftOut: string[];
  hidesTime: boolean;
};

/**
 * What the picture of a year says: covers, time and counts, and never a word from the journal.
 * A game that hides how far along it is doesn't count as beaten.
 */
export function yearPicture({ list, year, minutes, leftOut, hidesTime }: Input): YearPicture {
  const shown = list.filter(({ game }) => !leftOut.includes(game.id));
  const time = Math.floor(shown.reduce((sum, { game }) => sum + (minutes.get(game.id) ?? 0), 0));
  return {
    year,
    minutes: hidesTime || time === 0 ? null : time,
    beaten: countBeaten(shown),
    busiest: busiestMonth(shown)?.month ?? null,
    games: shown.map(({ game }) => game),
  };
}

/** Everything on it in words, for VoiceOver. */
export function describeYearPicture({ year, minutes, beaten, busiest, games }: YearPicture): string {
  return [
    `${year} in games`,
    countGames(games.length),
    beaten > 0 && `${beaten} beaten`,
    busiest !== null && `Busiest in ${monthName(busiest)}`,
    minutes !== null && `${describeHours(minutes)} played`,
    ...games.map(({ title }) => title),
  ]
    .filter(Boolean)
    .join('. ');
}

/** How many covers fit next to each other, and in all. More games make them smaller, up to a point. */
export function coverGrid(count: number): { across: number; shown: number } {
  const across = count <= 3 ? 3 : count <= 12 ? 4 : count <= 20 ? 5 : 6;
  return { across, shown: Math.min(count, 36) };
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
