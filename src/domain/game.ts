import { ValidationError } from './errors';

/** Saved values. Labels can change, these can't. */
export const playStates = {
  notStarted: "Haven't started",
  started: 'Started',
  playing: 'Currently playing',
  onHold: 'On hold',
  beaten: 'Beaten',
  dropped: 'Dropped',
} as const;
export type PlayState = keyof typeof playStates;

export const genres = {
  action: 'Action',
  adventure: 'Adventure',
  fighting: 'Fighting',
  horror: 'Horror',
  mystery: 'Mystery',
  platformer: 'Platformer',
  puzzle: 'Puzzle',
  racing: 'Racing',
  rpg: 'RPG',
  scifi: 'Sci-fi',
  shooter: 'Shooter',
  simulation: 'Simulation',
  sports: 'Sports',
  strategy: 'Strategy',
} as const;
export type Genre = keyof typeof genres;

export const ownerships = {
  owned: 'Own it',
  borrowed: 'Borrowed',
  subscription: 'Subscription',
  formerlyOwned: 'Used to own it',
} as const;
export type Ownership = keyof typeof ownerships;

/** What a player can write about a game. Only the title is needed. */
export type GameDetails = {
  title: string;
  officialTitle: string | null;
  platform: string | null;
  region: string | null;
  releaseYear: number | null;
  ownership: Ownership | null;
  genre: Genre | null;
};

/** Where a game stands. Every one of these is independent of the others. */
export type GameStatus = {
  playState: PlayState;
  wantsToPlay: boolean;
  wantsToBuy: boolean;
  favorite: boolean;
};

export type Game = GameDetails &
  GameStatus & {
    id: string;
    /** The picture the player picked. Without one, the app chooses. */
    cover: string | null;
    /** UTC instants, ISO 8601. */
    archivedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };

export type Playthrough = {
  id: string;
  gameId: string;
  editionId: string;
  startedAt: string;
};

export const maxTitleLength = 200;
export const maxDetailLength = 60;

/** Counts characters the way a person would, so emoji are not counted twice. */
const lengthOf = (text: string) => Array.from(text).length;

/** Trims the ends and otherwise keeps the title exactly as the player typed it. */
export function parseGameTitle(input: string): string {
  const title = input.trim();
  if (!title) throw new ValidationError('Type a title first.');
  if (lengthOf(title) > maxTitleLength) {
    throw new ValidationError(`Keep the title under ${maxTitleLength} characters.`);
  }
  return title;
}

function parseOptional(input: string | null | undefined, name: string, limit: number): string | null {
  const text = input?.trim() ?? '';
  if (lengthOf(text) > limit) throw new ValidationError(`Keep the ${name} under ${limit} characters.`);
  return text || null;
}

export function parseReleaseYear(input: string): number | null {
  const text = input.trim();
  if (!text) return null;
  const year = Number(text);
  if (!/^\d{4}$/.test(text) || year < 1950 || year > 2100) {
    throw new ValidationError('Type the release year as four digits, such as 2004.');
  }
  return year;
}

export function parseGameDetails(input: Partial<GameDetails> & { title: string }): GameDetails {
  return {
    title: parseGameTitle(input.title),
    officialTitle: parseOptional(input.officialTitle, 'official title', maxTitleLength),
    platform: parseOptional(input.platform, 'platform', maxDetailLength),
    region: parseOptional(input.region, 'region', maxDetailLength),
    releaseYear: input.releaseYear ?? null,
    ownership: input.ownership ?? null,
    genre: input.genre ?? null,
  };
}
