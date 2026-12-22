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
  complete: { label: '100%', matches: (game) => active(game) && game.overall === 100 },
  favorites: { label: 'Favorites', matches: (game) => active(game) && game.favorite },
  wantToPlay: { label: 'Want to play', matches: (game) => active(game) && game.wantsToPlay },
  wantToBuy: { label: 'Want to buy', matches: (game) => active(game) && game.wantsToBuy },
  archived: { label: 'Archived', matches: (game) => !active(game) },
} satisfies Record<string, Filter>;

export type LibraryFilter = keyof typeof libraryFilters;

export const filterGames = (games: Game[], filter: LibraryFilter) =>
  games.filter(libraryFilters[filter].matches);

/** Filters that have something in them. The one in use stays, even when it empties. */
export function usefulFilters(games: Game[], current: LibraryFilter) {
  return (Object.keys(libraryFilters) as LibraryFilter[])
    .map((id) => ({ id, label: libraryFilters[id].label, count: filterGames(games, id).length }))
    .filter(({ id, count }) => count > 0 || id === 'all' || id === current);
}

/** A leading article doesn't count, so The Quiet Line is under Q. */
const sortTitle = (title: string) => title.trim().replace(/^(the|an|a)\s+(?=\S)/i, '');

const byTitle = (a: Game, b: Game) =>
  sortTitle(a.title).localeCompare(sortTitle(b.title), undefined, { sensitivity: 'base', numeric: true }) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id);

type Sort = { label: string; value: (game: Game) => string | number | null };

/** Highest or latest first, except titles. */
export const librarySorts = {
  lastPlayed: { label: 'Last played', value: (game) => game.lastPlayedAt },
  added: { label: 'Recently added', value: (game) => game.createdAt },
  title: { label: 'Title', value: () => null },
  rating: { label: 'Rating', value: (game) => game.stars },
  playTime: { label: 'Play time', value: (game) => game.playMinutes || null },
  percent: { label: 'Percent done', value: (game) => game.overall },
} satisfies Record<string, Sort>;

export type LibrarySort = keyof typeof librarySorts;

export const toLibrarySort = (saved: string | null): LibrarySort =>
  saved !== null && saved in librarySorts ? (saved as LibrarySort) : 'lastPlayed';

/** Games with nothing to sort by go last. Ties go by title. */
export function sortGames(games: Game[], sort: LibrarySort): Game[] {
  const { value }: Sort = librarySorts[sort];
  return [...games].sort((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === second) return byTitle(a, b);
    if (first === null) return 1;
    if (second === null) return -1;
    return first < second ? 1 : -1;
  });
}

const shelfOrder = ['playing', 'onHold', 'started', 'notStarted', 'beaten', 'dropped'] as const;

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
