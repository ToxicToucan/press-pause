/** What stands on the shelves. Only games so far. */

import { playStates, type Game, type PlayState } from './game';

/**
 * The sorts of things that can stand on a shelf. This app has games. Another app from the same code can
 * have books or films, with the same journal behind them, so what differs from one to the next goes here.
 * The states have the same saved IDs for every kind, and only their words change: a book that is
 * `playing` would say Reading. docs/FOUNDATION.md has the rest.
 */
export const kinds = {
  game: { states: playStates },
} satisfies Record<string, { states: Record<PlayState, string> }>;
export type Kind = keyof typeof kinds;

/** One this app doesn't know shows as a game, and keeps its own kind in the journal. */
export const toKind = (saved: string): Kind => (Object.hasOwn(kinds, saved) ? (saved as Kind) : 'game');

/** Where it stands, in the words for its kind. */
export const stateOf = ({ kind, playState }: Pick<Game, 'kind' | 'playState'>): string =>
  kinds[kind].states[playState];
