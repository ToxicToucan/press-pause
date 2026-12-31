/** The rules of Home: which games a filter shows, how they are sorted, and which game is Now playing. */

import { inOrder, inTitleOrder } from '@/domain/basics/order';
import { bare } from '@/domain/world/person';

import type { Collection } from './collection';
import { playStates, type Game, type PlayState } from './game';

type Filter = { label: string; matches: (game: Game) => boolean };

const active = (game: Game) => game.archivedAt === null;

/** A game can be in several of these, so the counts need not add up to All. */
export const libraryFilters = {
  all: { label: 'All games', matches: active },
  playing: { label: playStates.playing, matches: (game) => active(game) && game.playState === 'playing' },
  onHold: { label: playStates.onHold, matches: (game) => active(game) && game.playState === 'onHold' },
  started: { label: playStates.started, matches: (game) => active(game) && game.playState === 'started' },
  notStarted: {
    label: playStates.notStarted,
    matches: (game) => active(game) && game.playState === 'notStarted',
  },
  beaten: { label: playStates.beaten, matches: (game) => active(game) && game.playState === 'beaten' },
  dropped: { label: playStates.dropped, matches: (game) => active(game) && game.playState === 'dropped' },
  upNext: { label: 'Up next', matches: (game) => active(game) && game.queuePosition !== null },
  complete: {
    label: '100%',
    matches: (game) => active(game) && game.overall === 100 && !game.hidesProgress,
  },
  favorites: { label: 'Favorites', matches: (game) => active(game) && game.favorite },
  wantToPlay: { label: 'Want to play', matches: (game) => active(game) && game.wantsToPlay },
  wantToBuy: { label: 'Want to buy', matches: (game) => active(game) && game.wantsToBuy },
  replay: { label: 'Want to replay', matches: (game) => active(game) && game.wantsReplay },
  unrated: { label: 'Not rated', matches: (game) => active(game) && game.rating === null },
  archived: { label: 'Archived', matches: (game) => !active(game) },
} satisfies Record<string, Filter>;

/** One of the lists above, or a collection of the player's own. */
export type LibraryFilter = keyof typeof libraryFilters | `in:${string}`;

/** The collection a filter stands for. */
export const collectionOf = (filter: LibraryFilter) => (filter.startsWith('in:') ? filter.slice(3) : null);

/**
 * The games that belong under one filter of Home, which is one of the app's own or a collection. Archived
 * games only show under Archived.
 */
export function filterGames(games: Game[], filter: LibraryFilter): Game[] {
  const id = collectionOf(filter);
  return games.filter(
    id === null
      ? libraryFilters[filter as keyof typeof libraryFilters].matches
      : (game) => active(game) && game.collectionIds.includes(id),
  );
}

/** With more games than this, a list to pick one from has a box to find it in. */
const fewGames = 10;

export const isLargeLibrary = (games: unknown[]) => games.length > fewGames;

/** Games with all of these words in one of their titles. Titles that start with them come first. */
export function findGames(games: Game[], typed: string): Game[] {
  const words = bare(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) return games;
  const start = words.join(' ');
  const starting: Game[] = [];
  const others: Game[] = [];
  for (const game of games) {
    const titles = [game.title, game.officialTitle ?? ''].map(bare);
    if (titles.some((title) => title.startsWith(start))) starting.push(game);
    else if (titles.some((title) => words.every((word) => title.includes(word)))) others.push(game);
  }
  return [...starting, ...others];
}

/** Up Next in the player's order. */
export const upNext = (games: Game[]) =>
  filterGames(games, 'upNext').sort((a, b) => (a.queuePosition ?? 0) - (b.queuePosition ?? 0));

/** The last time it was played, or was set to Playing. */
const lastStarted = ({ lastPlayedAt, playState, stateChangedAt, createdAt }: Game) =>
  [lastPlayedAt ?? '', playState === 'playing' ? (stateChangedAt ?? createdAt) : ''].sort()[1];

/** "3 playing, 2 on hold, 2 finished". Leaves out what there is none of, and names `most` states at most. */
export function describeLibrary(games: Game[], most: number): string {
  const words = { playing: 'playing', onHold: 'on hold', beaten: 'beaten', notStarted: 'not started' };
  const counts = (Object.keys(words) as (keyof typeof words)[])
    .map((state) => ({ count: filterGames(games, state).length, word: words[state] }))
    .filter(({ count }) => count > 0)
    .slice(0, most)
    .map(({ count, word }) => `${count} ${word}`);
  const { length } = filterGames(games, 'all');
  return counts.join(', ') || (length === 1 ? '1 game' : `${length} games`);
}

/** A game the player chose to see first, until another one is played or started after that. */
export type NowPicked = { id: string; at: string };

/** Reads what Switch game saved: an ID and a time. */
export function toNowPicked(saved: string | null): NowPicked | null {
  const [id, at] = saved?.split(' ') ?? [];
  return id && at ? { id, at } : null;
}

/**
 * Games being played: the one with the timer on, then whatever was played or started last. A session
 * that was paused and never ended keeps its game in here, but not in front of a newer one. A game the
 * player picked since then comes before all of them. `isStand` is for the stand in the bookcase, where any game
 * can be looked at without calling it one that is being played.
 */
export function nowPlaying(
  games: Game[],
  runningId: string | undefined,
  open: string[],
  picked: NowPicked | null = null,
  isStand = false,
): Game[] {
  const isPicked = picked !== null && !games.some((game) => lastStarted(game) > picked.at);
  const runs = ({ id }: Game) => Number(id === runningId);
  const comesFirst = ({ id }: Game) => Number(isPicked && id === picked.id);
  return filterGames(games, 'all')
    .filter(
      (game) =>
        game.playState === 'playing' ||
        runs(game) ||
        open.includes(game.id) ||
        (isStand && comesFirst(game) > 0),
    )
    .sort(
      (a, b) => comesFirst(b) - comesFirst(a) || runs(b) - runs(a) || inOrder(lastStarted(b), lastStarted(a)),
    );
}

/** The list with one item moved up or down. */
export function moveBy<T>(list: T[], item: T, by: -1 | 1): T[] {
  const from = list.indexOf(item);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Filters that have something in them. The one in use stays, even when it empties. */
export function usefulFilters(games: Game[], current: LibraryFilter, collections: Collection[] = []) {
  const own = collections.map(({ id, name }) => ({ id: `in:${id}` as LibraryFilter, label: name }));
  const built = (Object.keys(libraryFilters) as (keyof typeof libraryFilters)[]).map((id) => ({
    id: id as LibraryFilter,
    label: libraryFilters[id].label as string,
  }));
  return [...built, ...own]
    .map(({ id, label }) => ({ id, label, count: filterGames(games, id).length }))
    .filter(({ id, count }) => count > 0 || id === 'all' || id === current);
}

/** A leading article doesn't count, so The Quiet Line is under Q. */
const sortTitle = (title: string) => title.trim().replace(/^(the|an|a)\s+(?=\S)/i, '');

const byTitle = (a: Game, b: Game) =>
  inTitleOrder(sortTitle(a.title), sortTitle(b.title)) ||
  inOrder(a.createdAt, b.createdAt) ||
  inOrder(a.id, b.id);

type Sort = { label: string; value: (game: Game) => string | number | null };

/** Highest or latest first, except titles. */
export const librarySorts = {
  lastPlayed: { label: 'Last played', value: (game) => game.lastPlayedAt },
  added: { label: 'Recently added', value: (game) => game.createdAt },
  title: { label: 'Title', value: () => null },
  rating: { label: 'Rating', value: (game) => game.rating?.score ?? null },
  playTime: { label: 'Play time', value: (game) => game.playMinutes || null },
  percent: { label: 'Percent done', value: (game) => (game.hidesProgress ? null : game.overall) },
  priority: {
    label: 'Priority',
    value: ({ priority }) => priority && { high: 3, medium: 2, low: 1 }[priority],
  },
  custom: { label: 'Custom', value: () => null },
} satisfies Record<string, Sort>;

export type LibrarySort = keyof typeof librarySorts;

export const toLibrarySort = (saved: string | null): LibrarySort =>
  saved !== null && saved in librarySorts ? (saved as LibrarySort) : 'lastPlayed';

/** Reads the order the player dragged the games into. */
export const toLibraryOrder = (saved: string | null): string[] => saved?.split(',').filter(Boolean) ?? [];

/**
 * Games with nothing to sort by go last. Ties go by title. `order` is for Custom, where games that
 * were added since come first, so they aren't missed.
 */
export function sortGames(games: Game[], sort: LibrarySort, order: readonly string[] = []): Game[] {
  if (sort === 'custom') {
    const places = new Map(order.map((id, index) => [id, index]));
    const place = ({ id }: Game) => places.get(id) ?? -1;
    return [...games].sort(
      (a, b) => place(a) - place(b) || inOrder(b.createdAt, a.createdAt) || byTitle(a, b),
    );
  }
  const { value }: Sort = librarySorts[sort];
  return [...games].sort((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === second) return byTitle(a, b);
    if (first === null) return 1;
    if (second === null) return -1;
    return first < second ? 1 : -1;
  });
}

/** The play states, from the ones to pick up again to the ones that are over. */
export const shelfOrder = ['playing', 'onHold', 'started', 'notStarted', 'beaten', 'dropped'] as const;

/** One shelf per play state that has games in it. */
export const toShelves = (games: Game[]): { state: PlayState; games: Game[] }[] =>
  shelfOrder
    .map((state) => ({ state, games: filterGames(games, state) }))
    .filter((shelf) => shelf.games.length > 0);

/** Ignores case, accents, width and punctuation, so near copies still match. */
const comparable = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\s!-/:-@[-`{-~‘’“”–—・™®©]/g, '')
    .toLowerCase();

/** Games that are probably the same one. Never merges anything, only points them out. */
export function likelyDuplicates(games: Game[], titles: (string | null)[]): Game[] {
  const wanted = new Set(titles.map((title) => comparable(title ?? '')).filter(Boolean));
  return games.filter((game) =>
    [game.title, game.officialTitle].some((title) => title && wanted.has(comparable(title))),
  );
}
