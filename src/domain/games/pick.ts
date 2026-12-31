/** What should I play? Which games can come up, and why this one did. */

import { describeDay } from '@/domain/basics/dates';
import type { Game, Genre } from './game';
import { filterGames } from './library';

/** Where a pick can come from. Labels can change, these can't. */
export const pickSources = {
  notStarted: "Haven't started",
  onHold: 'On hold',
  upNext: 'Up next',
  replay: 'Want to replay',
} as const;
export type PickSource = keyof typeof pickSources;

export type PickRules = {
  /** Null takes from all of the sources. */
  source: PickSource | null;
  genre: Genre | null;
  platform: string | null;
};
export const anyGame: PickRules = { source: null, genre: null, platform: null };

/** A game on the shopping list, or one that is gone, can't be played tonight. */
const isAtHand = (game: Game) => !game.wantsToBuy && game.ownership !== 'formerlyOwned';

/**
 * The games that "Pick a game" may choose from: at hand, and fitting what the player asked for. A rule that
 * is null doesn't count.
 */
export function candidates(games: Game[], { source, genre, platform }: PickRules): Game[] {
  const sources = source ? [source] : (Object.keys(pickSources) as PickSource[]);
  const found = new Set(sources.flatMap((id) => filterGames(games, id)));
  // Going through `games` and not through what was found keeps their order, and a game under two sources is
  // in it once.
  return games.filter(
    (game) =>
      found.has(game) &&
      isAtHand(game) &&
      (genre === null || game.genre === genre) &&
      (platform === null || game.platform === platform),
  );
}

const weights = { high: 3, medium: 2, low: 1 } as const;
const weightOf = ({ priority }: Game) => (priority ? weights[priority] : 1);

/** One of them by chance. `random` is from 0 up to 1. The last pick only comes back when nothing else is left. */
export function pickOne(from: Game[], random: number, last?: string): Game | null {
  const others = from.filter(({ id }) => id !== last);
  const pool = others.length > 0 ? others : from;
  // Picture the games side by side on a line, each as wide as its weight. `random` says how far along the
  // line to point, so a wide one is hit more often.
  let left = random * pool.reduce((sum, game) => sum + weightOf(game), 0);
  for (const game of pool) {
    left -= weightOf(game);
    if (left < 0) return game;
  }
  return pool.at(-1) ?? null;
}

/** Why this one is in the hat, from what the player saved and nothing else. */
export function reasonsFor(game: Game, now = new Date()): string[] {
  const added = describeDay(game.createdAt, now).toLowerCase();
  const played = game.lastPlayedAt && describeDay(game.lastPlayedAt, now).toLowerCase();
  return [
    game.queuePosition !== null && "It's in Up next.",
    game.playState === 'notStarted' && `You added it ${added} and haven't started.`,
    game.playState === 'onHold' && (played ? `On hold. You last played ${played}.` : 'On hold.'),
    game.wantsReplay && 'You want to replay it.',
    game.wantsToPlay && 'You want to play it.',
    game.priority === 'high' && 'High priority.',
  ].filter((reason) => typeof reason === 'string');
}
