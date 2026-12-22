/** What the app receives. `docs/GAME-LOOKUP.md` describes it. Installed apps rely on it, so only add to it. */

/** The same keys as `genres` in the app's `src/domain/game.ts`. */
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

export type FoundGame = {
  /** Starts with the source, so another source can be added later. */
  id: string;
  title: string;
  year: number | null;
  /** Each platform once, with its earliest year. */
  releases: { platform: string; year: number | null }[];
  genre: Genre | null;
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
