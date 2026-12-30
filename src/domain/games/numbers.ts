/** Adds up play time and finished games, for Your numbers. */

import { inOrder, inTitleOrder } from '@/domain/basics/order';
import type { Game } from './game';

/** A piece of play time with a day. Null minutes means nobody said how long it was. */
export type TimeSpent = { gameId: string; at: string; minutes: number | null };

/** A day such as 2026-12-24 on which a game was finished. A replay has one of its own. */
export type Finish = { gameId: string; day: string };

export type Bar = { key: string; label: string; minutes: number };

const sum = (spent: TimeSpent[]) => spent.reduce((total, { minutes }) => total + (minutes ?? 0), 0);
const yearOf = (instant: string) => new Date(instant).getFullYear();
const finishedIn = ({ day }: Finish) => Number(day.slice(0, 4));

/** Years with anything in them, newest first. */
export const yearsIn = (spent: TimeSpent[], finishes: Finish[]): number[] =>
  [...new Set([...spent.map(({ at }) => yearOf(at)), ...finishes.map(finishedIn)])].sort((a, b) => b - a);

/**
 * What a year adds up to, or everything when `year` is null. Days are the ones on this phone.
 * Time the player filled in as a total has no day, so it only counts toward everything.
 */
export function addUp(games: Game[], spent: TimeSpent[], finishes: Finish[], year: number | null) {
  const known = new Set(games.map(({ id }) => id));
  const mine = spent.filter(({ gameId, at }) => known.has(gameId) && (year === null || yearOf(at) === year));
  const byGame = new Map<string, number>();
  if (year === null) games.forEach(({ id, playMinutes }) => byGame.set(id, playMinutes));
  else mine.forEach(({ gameId, minutes }) => byGame.set(gameId, (byGame.get(gameId) ?? 0) + (minutes ?? 0)));

  const minutes = Math.floor([...byGame.values()].reduce((total, value) => total + value, 0));
  const most = games
    .map((game): Bar => ({ key: game.id, label: game.title, minutes: Math.floor(byGame.get(game.id) ?? 0) }))
    .filter((bar) => bar.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || a.label.localeCompare(b.label));

  const months =
    year === null
      ? []
      : Array.from({ length: 12 }, (_, month): Bar => {
          const within = mine.filter(({ at }) => new Date(at).getMonth() === month);
          return {
            key: String(month),
            label: new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long' }),
            minutes: Math.floor(sum(within)),
          };
        });
  const years = yearsIn(mine, []).map((each): Bar => ({
    key: String(each),
    label: String(each),
    minutes: Math.floor(sum(mine.filter(({ at }) => yearOf(at) === each))),
  }));

  const inMonths = new Map<string, number>();
  if (year !== null) {
    for (const { gameId, at, minutes: spent } of mine) {
      const key = `${gameId} ${new Date(at).getMonth() + 1}`;
      inMonths.set(key, (inMonths.get(key) ?? 0) + (spent ?? 0));
    }
  }

  const unknown = mine.filter((item) => item.minutes === null);
  return {
    minutes,
    most,
    /** Games with any play in them, also when nobody said how long. */
    played: new Set([...most.map(({ key }) => key), ...unknown.map(({ gameId }) => gameId)]).size,
    /** Months of the year, or years when it is about everything. */
    when: year === null ? years : months,
    /** The time of one game in the year, or in one month of it from 1 to 12. 0 when none was written down. */
    of: (gameId: string, month?: number) =>
      Math.floor((month ? inMonths.get(`${gameId} ${month}`) : byGame.get(gameId)) ?? 0),
    /** Part of the total that has no day. */
    undated: year === null ? Math.max(0, minutes - Math.floor(sum(mine))) : 0,
    /** Stopping points without a length. They are left out, not counted as nothing. */
    unknown: unknown.length,
    finished: finishes
      .filter((finish) => year === null || finishedIn(finish) === year)
      .map(({ gameId, day }) => ({ day, game: games.find(({ id }) => id === gameId) }))
      .filter((finish): finish is { day: string; game: Game } => finish.game !== undefined)
      .sort((a, b) => inOrder(b.day, a.day) || inTitleOrder(a.game.title, b.game.title)),
  };
}
