/** What a game is: its fields, its play states, and the rules for what can be saved. */

import { ValidationError } from '@/domain/basics/errors';
import type { Kind } from './kinds';
import type { PartRating } from './review';
import type { Rating } from './score';

/** Where a game's page gets its colors. */
export const pageColors = { theme: 'Theme', cover: 'Match cover' } as const;
export type PageColors = keyof typeof pageColors;

/** Saved values. Labels can change, these can't. */
export const playStates = {
  notStarted: "Haven't started",
  started: 'Tried it',
  playing: 'Playing',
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

export const formats = { physical: 'Physical', digital: 'Digital' } as const;
export type Format = keyof typeof formats;

export const priorities = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
} as const;
export type Priority = keyof typeof priorities;

/** One way the player has a game. A game shows its first copy, and can have more. */
export type CopyDetails = {
  platform: string | null;
  region: string | null;
  releaseYear: number | null;
  ownership: Ownership | null;
  format: Format | null;
  /** Where it is, such as a store, a service or a shelf. */
  store: string | null;
};
export type Copy = CopyDetails & { id: string };

/** What a player can write about a game. Only the title is needed. */
export type GameDetails = CopyDetails & {
  title: string;
  officialTitle: string | null;
  genre: Genre | null;
  /** Who made it, who put it out, and how many can play, such as 1-4. */
  developer: string | null;
  publisher: string | null;
  players: string | null;
};

/**
 * What can be saved about a game. The description isn't part of `GameDetails`, because it is long and
 * lists of games don't show it. Left out, it stays as it is.
 */
export type GameInput = Partial<GameDetails> & { title: string; description?: string | null };

/** Where a game stands. Every one of these is independent of the others. */
export type GameStatus = {
  playState: PlayState;
  wantsToPlay: boolean;
  wantsToBuy: boolean;
  favorite: boolean;
  /** Percentages from 0 to 100 with one decimal. Null means the player hasn't said. */
  story: number | null;
  overall: number | null;
  /** 0.5 to 5 in halves. */
  rating: Rating | null;
  /** Ratings for parts of it, such as Music. Empty when there are none. */
  partRatings: PartRating[];
  review: string | null;
  priority: Priority | null;
  wantsReplay: boolean;
  /** Keeps percentages out of sight everywhere except the page that edits them. */
  hidesProgress: boolean;
  /** A day such as 2026-12-24, or only a month such as 2026-12, or a year. */
  finishedOn: string | null;
};

/** The pictures of a game, as codes from picture.ts. */
export type GamePictures = Pick<Game, 'cover' | 'banner' | 'spine'>;
/** All of them as they are now, for Undo. */
export const picturesOf = ({ cover, banner, spine }: GamePictures): GamePictures => ({
  cover,
  banner,
  spine,
});

export type Game = GameDetails &
  GameStatus & {
    id: string;
    kind: Kind;
    /** The picture the player picked. Without one, the app chooses. */
    cover: string | null;
    /** A photo of its own for the banner. Without one, the banner follows the cover. */
    banner: string | null;
    /** A photo for the spine of its box in the bookcase. Without one, the spine shows the title. */
    spine: string | null;
    /** What a photo cover says about color, read by toCoverColors. Null until a page asks. */
    coverColors: string | null;
    /** Its own choice of page colors. Null follows the one for every game. */
    pageColors: PageColors | null;
    /** Its place in Up Next, lowest first. Null when it isn't in there. */
    queuePosition: number | null;
    collectionIds: string[];
    /** Its own page arrangement, read by toSections. Null follows the one for every game. */
    sections: string | null;
    /** The tabs the player turned on or off, as `src/domain/games/tabs.ts` saves them. */
    tabs: string | null;
    /** The order of its tabs, read by toTabOrder. Null is the usual one. */
    tabOrder: string | null;
    /** The tabs picked for Focus Mode. Null is the usual ones. */
    focusTabs: string | null;
    /** The tabs its layout starts with, read by startsWith. Null leaves it to the genre. */
    startingTabs: string | null;
    /** Which game this is in the lookup, such as igdb:1234. */
    lookupId: string | null;
    /** Everything timed or written down. A timer that is still on counts once it is paused. */
    playMinutes: number;
    lastPlayedAt: string | null;
    /** When it last went to another state. */
    stateChangedAt: string | null;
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

const maxTitleLength = 200;
export const maxDetailLength = 60;
export const maxCompanyLength = 80;
export const maxDescriptionLength = 4000;
const maxReviewLength = 20_000;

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

/**
 * The year from what was typed, or null for nothing. It has to be a likely one, so a slip such as 20004 is
 * noticed.
 */
export function parseReleaseYear(input: string): number | null {
  const text = input.trim();
  if (!text) return null;
  const year = Number(text);
  if (!/^\d{4}$/.test(text) || year < 1950 || year > 2100) {
    throw new ValidationError('Type the release year as four digits, such as 2004.');
  }
  return year;
}

/** Accepts "47.3", "47,3" and "47.3%". Empty means unknown, which is not the same as 0. `name` is the box it was typed in. */
export function parsePercent(typed: string, name?: string): number | null {
  const text = typed.normalize('NFKC').trim().replace(/\s*%$/, '').replace(',', '.');
  if (!text) return null;
  const value = Number(text);
  if (!/^\d{1,3}(\.\d)?$/.test(text) || value > 100) {
    const start = name ? `${name} needs` : 'Write';
    throw new ValidationError(`${start} a number from 0 to 100, such as 47 or 47.3.`);
  }
  return value;
}

export const parseReview = (typed: string) => parseOptional(typed, 'review', maxReviewLength);

/** Takes a day such as 2026-12-24. Empty means the player hasn't said. */
export function parseDay(typed: string): string | null {
  const text = typed.normalize('NFKC').trim();
  if (!text) return null;
  const [, year, month, day] = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text) ?? [];
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number(year) < 1950 || date.getUTCDate() !== Number(day)) {
    throw new ValidationError('Write the day as year-month-day, such as 2026-12-24.');
  }
  return date.toISOString().slice(0, 10);
}

/** When a game was finished: a day, or only the month or the year, for one from long ago. */
export function parseFinished(typed: string): string | null {
  const [, year, month] = /^\s*(\d{4})(?:-(\d{1,2}))?\s*$/.exec(typed.normalize('NFKC')) ?? [];
  if (!year) return parseDay(typed);
  if (Number(year) < 1950 || (month && (Number(month) < 1 || Number(month) > 12))) {
    throw new ValidationError('Write when you finished it as 2026-12-24, 2026-12 or 2026.');
  }
  return month ? `${year}-${month.padStart(2, '0')}` : year;
}

/** Checks the details of one copy. What wasn't filled in becomes null. */
export const parseCopy = (input: Partial<CopyDetails>): CopyDetails => ({
  platform: parseOptional(input.platform, 'platform', maxDetailLength),
  region: parseOptional(input.region, 'region', maxDetailLength),
  releaseYear: input.releaseYear ?? null,
  ownership: input.ownership ?? null,
  format: input.format ?? null,
  store: parseOptional(input.store, 'store', maxDetailLength),
});

/** The title without anything a file name can't have. Cut by whole letters, or half an emoji could be left. */
export const fileName = (title: string, otherwise = 'Game') =>
  Array.from(
    title
      .replace(/[\\/:*?"<>|\s]+/g, ' ')
      // A dot in front hides a file, and ".hack" is a real game.
      .replace(/^[.\s]+/, '')
      .trim(),
  )
    .slice(0, 60)
    .join('')
    .trim() || otherwise;

export const describeCopy = ({ platform, region, releaseYear, ownership, format, store }: CopyDetails) =>
  [platform, format && formats[format], store, ownership && ownerships[ownership], region, releaseYear]
    .filter(Boolean)
    .join(' · ');

export const parseDescription = (typed: string | null) =>
  parseOptional(typed, 'description', maxDescriptionLength);

/**
 * Checks everything in the form of a game. Saving goes through this, so nothing that is too long or has no
 * title reaches the database.
 */
export function parseGameDetails(input: GameInput): GameDetails {
  return {
    title: parseGameTitle(input.title),
    officialTitle: parseOptional(input.officialTitle, 'official title', maxTitleLength),
    ...parseCopy(input),
    genre: input.genre ?? null,
    developer: parseOptional(input.developer, 'developer', maxCompanyLength),
    publisher: parseOptional(input.publisher, 'publisher', maxCompanyLength),
    players: parseOptional(input.players, 'number of players', maxDetailLength),
  };
}
