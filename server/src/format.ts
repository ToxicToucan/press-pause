/** What the app receives. `docs/GAME-LOOKUP.md` describes it. Installed apps rely on it, so only add to it. */

/** The same keys as `genres` in the app's `src/domain/games/game.ts`. */
export type Genre =
  | 'action'
  | 'adventure'
  | 'fighting'
  | 'horror'
  | 'mystery'
  | 'platformer'
  | 'puzzle'
  | 'racing'
  | 'rpg'
  | 'scifi'
  | 'shooter'
  | 'simulation'
  | 'sports'
  | 'strategy';

export type OtherTitle = {
  title: string;
  /** Japan, Korea, Europe or North America. */
  region: string | null;
  /** Whether this is what the player typed. */
  typed: boolean;
};

export type FoundGame = {
  /** Starts with the source, so another source can be added later. One region's release ends in it, as in igdb:1@japan. */
  id: string;
  title: string;
  /** The title it has somewhere else, such as King's Field II in Japan. The one that was typed, if there is one. */
  alsoCalled: OtherTitle | null;
  /** Set when this is the release of one region, with its title, cover and years. Null for the game as a whole. */
  region: string | null;
  year: number | null;
  /** Each platform once, with its earliest year. */
  releases: { platform: string; year: number | null }[];
  genre: Genre | null;
  /** What it is about, in a few sentences. Never IGDB's storyline, which tells how a game ends. */
  description: string | null;
  /** At most two of each, in IGDB's order. */
  developers: string[];
  publishers: string[];
  /** Such as "1", "1-4" or "1, 16 online". */
  players: string | null;
  cover: { small: string; large: string } | null;
  links: { wiki: string | null; wikipedia: string | null; official: string | null };
};

export type SearchAnswer = {
  results: FoundGame[];
  source: { name: string; url: string };
};

export const problems = {
  bad_search: 400,
  not_found: 404,
  slow_down: 429,
  unavailable: 502,
  busy: 503,
  not_ready: 503,
} as const;
export type Problem = keyof typeof problems;

export class LookupError extends Error {
  readonly problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}
