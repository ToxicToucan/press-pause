import { playStates, type Game } from './game';

type Filter = { label: string; matches: (game: Game) => boolean };

const active = (game: Game) => game.archivedAt === null;

/** A game can be in several of these, so the counts need not add up to All. */
export const libraryFilters = {
  all: { label: 'All', matches: active },
  playing: { label: 'Playing', matches: (game) => active(game) && game.playState === 'playing' },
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
