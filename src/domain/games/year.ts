/** Works out in which months a game was played. */

import { inTitleOrder } from '@/domain/basics/order';
import { today } from '@/domain/basics/dates';
import type { Game, PlayState } from './game';
import { stateOf } from './kinds';
import type { Finish } from './numbers';
import { starsOf } from './score';

/** Something that happened with a game. Notes and to-dos are only a hint that it was played. */
export type PlayedMark = { gameId: string; at: string; kind: 'played' | 'written' };

export type ChangeMark = {
  gameId: string;
  was: PlayState | null;
  state: PlayState;
  at: string;
  source: string;
};

/** What the player said about a month such as 2026-03, or a year such as 2026 without knowing the month. */
export type HandMonth = { gameId: string; month: string; isIn: boolean; at: string };

export type PlayedData = {
  marks: PlayedMark[];
  changes: ChangeMark[];
  finishes: Finish[];
  byHand: HandMonth[];
};

export type GameYear = {
  game: Game;
  /** From 1 to 12, in order. */
  months: number[];
  /** Some time in the year, and nobody knows when. */
  isUnsure: boolean;
  /** The months it was beaten in. */
  beatenIn: number[];
  /** Beaten in this year, also when the month isn't known. */
  isBeaten: boolean;
  /** Nothing in any year after this one. */
  isLatest: boolean;
};

const dayOf = (instant: string) => today(new Date(instant));
const monthOf = (instant: string) => dayOf(instant).slice(0, 7);
const pad = (month: number) => String(month).padStart(2, '0');
export const monthKey = (year: number, month: number) => `${year}-${pad(month)}`;

const played: readonly PlayState[] = ['playing', 'started'];
const ended: readonly PlayState[] = ['beaten', 'dropped'];

/**
 * Whether a change of play state says that the game was played that day. One that goes from Haven't
 * started to Beaten was most likely played long ago, a file says nothing about days, and what an older
 * journal still knew is only good enough for a game that was being played.
 */
function saysPlayed({ was, state, source, at }: ChangeMark, { createdAt }: Game): boolean {
  if (source === 'file') return false;
  // Someone filling in their old games marks them right after adding them.
  if (state === 'started' && was === 'notStarted') return dayOf(at) !== dayOf(createdAt);
  if (played.includes(state)) return true;
  return source !== 'before' && ended.includes(state) && was !== null && was !== 'notStarted';
}

/** Puts a list in piles, one for each game. */
const groupByGame = <T extends { gameId: string }>(list: T[]) => {
  const groups = new Map<string, T[]>();
  for (const item of list) {
    const group = groups.get(item.gameId);
    if (group) group.push(item);
    else groups.set(item.gameId, [item]);
  }
  return groups;
};

type Found = Map<string, string>;

/** The months a game was played in as far as the journal can tell, each with the newest thing in it. */
function workOut(
  game: Game,
  marks: PlayedMark[] = [],
  changes: ChangeMark[] = [],
  finishes: Finish[] = [],
): Found {
  const found: Found = new Map();
  const add = (month: string, at: string) => {
    if (at >= (found.get(month) ?? '')) found.set(month, at);
  };
  const timed = marks.filter(({ kind }) => kind === 'played');
  timed.forEach(({ at }) => add(monthOf(at), at));
  changes.filter((change) => saysPlayed(change, game)).forEach(({ at }) => add(monthOf(at), at));
  // Notes for a game to play one day, or about one from long ago, don't mean that it was played.
  const isOld = changes.length > 0 && changes.every(({ state }) => ended.includes(state));
  if (timed.length > 0 || (game.playState !== 'notStarted' && !isOld)) {
    marks.filter(({ kind }) => kind === 'written').forEach(({ at }) => add(monthOf(at), at));
  }
  // A day someone wrote down has no time, so what they say about the month itself counts for more.
  finishes.forEach(({ day }) => add(day.slice(0, 7), ''));
  return found;
}

/** The months and years of a game, after what the player changed by hand. */
function monthsOf(found: Found, byHand: HandMonth[] = []): Set<string> {
  const months = new Set(found.keys());
  for (const { month, isIn, at } of byHand) {
    if (isIn) months.add(month);
    // Playing it again after taking the month out puts it back.
    else if ((found.get(month) ?? '') <= at) months.delete(month);
  }
  // A year alone says nothing once one of its months is known.
  for (const month of [...months]) if (month.length > 4) months.delete(month.slice(0, 4));
  return months;
}

/** Every year with games in it, newest first, and the games of each. */
export type PlayedYears = Map<number, GameYear[]>;

/** Which games were played in which months, year by year. */
export function toYears(games: Game[], data: PlayedData): PlayedYears {
  const marks = groupByGame(data.marks);
  const changes = groupByGame(data.changes);
  const finishes = groupByGame(data.finishes);
  const byHand = groupByGame(data.byHand);
  const years = new Map<number, GameYear[]>();
  for (const game of games) {
    const { id } = game;
    const done = finishes.get(id) ?? [];
    const months = [...monthsOf(workOut(game, marks.get(id), changes.get(id), done), byHand.get(id))].sort();
    // Someone who hides how far they are doesn't want to be told that it's beaten.
    const beaten = game.hidesProgress ? [] : done.map(({ day }) => day.slice(0, 7));
    const inYears = [...new Set(months.map((month) => month.slice(0, 4)))];
    for (const year of inYears) {
      const within = months.filter((month) => month.startsWith(year));
      const known = within.filter((month) => month.length > 4);
      const entry: GameYear = {
        game,
        months: known.map((month) => Number(month.slice(5))),
        isUnsure: known.length === 0,
        beatenIn: known.filter((month) => beaten.includes(month)).map((month) => Number(month.slice(5))),
        isBeaten: beaten.some((month) => month.startsWith(year)),
        isLatest: year === inYears.at(-1),
      };
      years.set(Number(year), [...(years.get(Number(year)) ?? []), entry]);
    }
  }
  const last = ({ months }: GameYear) => months.at(-1) ?? 0;
  return new Map(
    [...years]
      .sort(([a], [b]) => b - a)
      .map(([year, list]) => [
        year,
        list.sort((a, b) => last(b) - last(a) || inTitleOrder(a.game.title, b.game.title)),
      ]),
  );
}

/** What the journal says about one game and year by itself, for a page that lets the player change it. */
export function workedOutMonths(game: Game, data: PlayedData, year: number): number[] {
  const mine = <T extends { gameId: string }>(list: T[]) => list.filter(({ gameId }) => gameId === game.id);
  return [...workOut(game, mine(data.marks), mine(data.changes), mine(data.finishes)).keys()]
    .filter((month) => month.startsWith(`${year}-`))
    .map((month) => Number(month.slice(5)))
    .sort((a, b) => a - b);
}

/** Every month a game was played in, such as 2026-03, or only the year when nobody knows more. */
export const allMonths = (game: Game, data: PlayedData): string[] =>
  [...toYears([game], data)]
    .flatMap(([year, [{ months }]]) =>
      months.length > 0 ? months.map((month) => monthKey(year, month)) : [String(year)],
    )
    .sort();

/** The same journal with another day in Finished on, to see what that would change. */
export function withFinish(data: PlayedData, { id, finishedOn }: Game, next: string | null): PlayedData {
  const old = data.finishes.findIndex(({ gameId, day }) => gameId === id && day === finishedOn);
  const rest = data.finishes.filter((_, index) => index !== old);
  return { ...data, finishes: next ? [...rest, { gameId: id, day: next }] : rest };
}

/** Only what differs from what the journal works out, so months to come still fill in by themselves. */
export function handChanges(
  year: number,
  workedOut: number[],
  picked: { months: number[]; isUnsure: boolean },
): { month: string; isIn: boolean }[] {
  const rows = Array.from({ length: 12 }, (_, index) => index + 1)
    .filter((month) => picked.months.includes(month) !== workedOut.includes(month))
    .map((month) => ({ month: monthKey(year, month), isIn: picked.months.includes(month) }));
  return picked.isUnsure ? [...rows, { month: String(year), isIn: true }] : rows;
}

/** The months with games in them, newest first. */
export const monthsWithGames = (list: GameYear[]) =>
  Array.from({ length: 12 }, (_, index) => 12 - index)
    .map((month) => ({ month, games: list.filter(({ months }) => months.includes(month)) }))
    .filter(({ games }) => games.length > 0);

export const monthName = (month: number, length: 'long' | 'short' = 'long') =>
  new Date(Date.UTC(2026, month - 1, 1)).toLocaleDateString(undefined, { month: length, timeZone: 'UTC' });

/** "Nov to Dec", "October", or "Jan, May to Jul" when there was a break. */
export function describeMonths(months: number[]): string {
  if (months.length === 1) return monthName(months[0]);
  const runs: number[][] = [];
  for (const month of months) {
    const run = runs.at(-1);
    if (run?.at(-1) === month - 1) run.push(month);
    else runs.push([month]);
  }
  return runs
    .map((run) =>
      [run[0], ...(run.length > 1 ? [run.at(-1)!] : [])].map((month) => monthName(month, 'short')),
    )
    .map((ends) => ends.join(' to '))
    .join(', ');
}

/** When a game was played and how it ended, in one line. */
export function describeGameYear({ game, months, isBeaten, isLatest }: GameYear, year: number): string {
  if (isBeaten && months.length < 2) return `Beaten in ${months.length ? monthName(months[0]) : year}`;
  const when = months.length ? describeMonths(months) : `Some time in ${year}`;
  if (isBeaten) return `${when}, beaten`;
  // The state is the one of today, so an older year doesn't get it, and neither does a beaten game without a day.
  const { playState, hidesProgress } = game;
  const tells = isLatest && !hidesProgress && playState !== 'notStarted' && playState !== 'beaten';
  return tells ? `${when}, ${stateOf(game).toLowerCase()}` : when;
}

/** The average of the ones with stars, to one decimal. Null when there are none. */
export function averageStars(list: GameYear[]): number | null {
  const stars = list.flatMap(({ game }) => (game.rating ? [starsOf(game.rating)] : []));
  if (stars.length === 0) return null;
  return Math.round((stars.reduce((sum, value) => sum + value, 0) / stars.length) * 10) / 10;
}

export const countBeaten = (list: GameYear[]) => list.filter(({ isBeaten }) => isBeaten).length;

/** The month with the most games. Null when no month stands out. */
export function busiestMonth(list: GameYear[]): { month: number; count: number } | null {
  const months = monthsWithGames(list).sort((a, b) => b.games.length - a.games.length);
  const [first, second] = months.map(({ games }) => games.length);
  if (!first || first < 2 || first === second) return null;
  return { month: months[0].month, count: first };
}

type LookBack = {
  /** The best rated, three at most. */
  favorites: GameYear[];
  firstBeaten: { game: Game; month: number } | null;
  longest: { game: Game; months: number } | null;
  busiest: ReturnType<typeof busiestMonth>;
  /** Still being played as the year turns. */
  goingOn: Game[];
};

const fewFavorites = 3;

/** What a year was like, from nothing but the player's own list. */
export function lookBack(list: GameYear[], year: number, now = new Date()): LookBack {
  const beaten = list
    .filter(({ beatenIn }) => beatenIn.length > 0)
    .map(({ game, beatenIn }) => ({ game, month: beatenIn[0] }))
    .sort((a, b) => a.month - b.month);
  const long = list
    .map(({ game, months }) => ({ game, months: months.length }))
    .sort((a, b) => b.months - a.months);
  const stoodOut = long.length > 0 && long[0].months > 2 && long[0].months !== long[1]?.months;
  const turns = yearToLookBackOn(now) === year;
  return {
    favorites: list
      .filter(({ game }) => game.rating !== null)
      .sort(
        (a, b) =>
          (b.game.rating?.score ?? 0) - (a.game.rating?.score ?? 0) ||
          Number(b.game.favorite) - Number(a.game.favorite),
      )
      .slice(0, fewFavorites),
    // With two in one month nobody knows which was first.
    firstBeaten: beaten.length > 0 && beaten[0].month !== beaten[1]?.month ? beaten[0] : null,
    longest: stoodOut ? long[0] : null,
    busiest: busiestMonth(list),
    goingOn: turns
      ? list.filter(({ game, isLatest }) => isLatest && game.playState === 'playing').map(({ game }) => game)
      : [],
  };
}

/** The year that Home looks back on: from December 26 through January. Null for the rest of the year. */
export function yearToLookBackOn(now = new Date()): number | null {
  if (now.getMonth() === 11 && now.getDate() >= 26) return now.getFullYear();
  return now.getMonth() === 0 ? now.getFullYear() - 1 : null;
}

export const countGames = (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`;

/** "You played 12 games and beat 7 of them." */
export function describeYear(list: GameYear[]): string {
  const beaten = countBeaten(list);
  const all = `You played ${countGames(list.length)}`;
  if (beaten === 0) return `${all}.`;
  if (beaten === list.length)
    return `${all} and beat ${beaten === 1 ? 'it' : beaten === 2 ? 'both' : 'all of them'}.`;
  return `${all} and beat ${beaten} of them.`;
}
