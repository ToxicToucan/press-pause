/**
 * The columns of the Excel file, and what bringing one in would change. A new detail of a game gets
 * a line in `columns`.
 */

import { parseCollectionName } from '@/domain/games/collection';
import { ValidationError } from '@/domain/basics/errors';
import {
  formats,
  genres,
  ownerships,
  parseDay,
  parseFinished,
  parseGameTitle,
  parsePercent,
  parseReleaseYear,
  parseReview,
  playStates,
  priorities,
  maxDetailLength,
  type CopyDetails,
  type Game,
  type GameDetails,
  type GameStatus,
} from '@/domain/games/game';
import { foldName, sameName } from '@/domain/world/place';
import { describeStars, parseRating, makeRating, starsOf, type Rating } from '@/domain/games/score';
import {
  dayOfSerial,
  type ColumnKind,
  type ReadCell,
  type ReadRow,
  tooBig,
  type ReadSheet,
  type Sheet,
  type SheetColumn,
  type SheetValue,
} from './xlsx';

/** What a spreadsheet can say about a game. */
export type GameValues = Pick<
  GameDetails,
  | 'title'
  | 'officialTitle'
  | 'platform'
  | 'genre'
  | 'releaseYear'
  | 'ownership'
  | 'format'
  | 'store'
  | 'region'
> &
  Pick<
    GameStatus,
    | 'playState'
    | 'story'
    | 'overall'
    | 'rating'
    | 'finishedOn'
    | 'priority'
    | 'wantsToPlay'
    | 'wantsToBuy'
    | 'wantsReplay'
    | 'favorite'
    | 'review'
  > & {
    /** With one decimal. */
    hours: number | null;
    isArchived: boolean;
    /** The names of its collections. */
    collections: string[];
  };
type GameField = keyof GameValues;
type Value = GameValues[GameField];

export type LibraryGame = Game & {
  copies: CopyDetails[];
  collections: string[];
};

type Column = {
  title: string;
  kind: ColumnKind;
  width: number;
  /** Other words for it in lists from elsewhere, best first. */
  aliases: string[];
  choices?: Record<string, string>;
  /** Other words for the choices. */
  words?: Record<string, string>;
};

/** Headings for time in minutes. The first is what Steam calls it. */
const inMinutes = ['playtime forever', 'playtime (minutes)', 'playtime minutes', 'minutes played'];

const columns: Record<GameField, Column> = {
  title: {
    title: 'Title',
    kind: 'text',
    width: 34,
    aliases: ['game title', 'game name', 'video game', 'game', 'name', 'games'],
  },
  platform: {
    title: 'Platform',
    kind: 'text',
    width: 16,
    aliases: ['system', 'console', 'platforms', 'played on'],
  },
  playState: {
    title: 'Status',
    kind: 'text',
    width: 15,
    aliases: ['play status', 'state', 'progress status', 'completion status'],
    choices: playStates,
    words: {
      'not started': 'notStarted',
      unplayed: 'notStarted',
      backlog: 'notStarted',
      'to play': 'notStarted',
      'want to play': 'notStarted',
      'plan to play': 'notStarted',
      'not played': 'notStarted',
      wishlist: 'notStarted',
      // What it was called before, so older files can still be read.
      started: 'started',
      tried: 'started',
      played: 'started',
      'in progress': 'playing',
      'currently playing': 'playing',
      'now playing': 'playing',
      paused: 'onHold',
      shelved: 'onHold',
      completed: 'beaten',
      complete: 'beaten',
      finished: 'beaten',
      done: 'beaten',
      mastered: 'beaten',
      abandoned: 'dropped',
      retired: 'dropped',
      quit: 'dropped',
    },
  },
  story: { title: 'Story done', kind: 'percent', width: 11, aliases: ['story %', 'story'] },
  overall: {
    title: 'Overall done',
    kind: 'percent',
    width: 13,
    aliases: [
      'overall %',
      'overall',
      'completion %',
      '% complete',
      'percent complete',
      'completion',
      'progress',
    ],
  },
  rating: { title: 'Stars', kind: 'number', width: 8, aliases: ['my rating', 'rating', 'my score', 'score'] },
  hours: {
    title: 'Hours played',
    kind: 'number',
    width: 13,
    aliases: [
      'hours',
      'playtime',
      'play time',
      'time played',
      'playtime (hours)',
      'playtime hours',
      'hours spent',
      ...inMinutes,
    ],
  },
  finishedOn: {
    title: 'Finished on',
    kind: 'date',
    width: 13,
    aliases: [
      'finished',
      'date finished',
      'date completed',
      'completed on',
      'completion date',
      'date beaten',
      'end date',
    ],
  },
  priority: { title: 'Priority', kind: 'text', width: 10, aliases: [], choices: priorities },
  wantsToPlay: { title: 'Want to play', kind: 'text', width: 13, aliases: [] },
  wantsToBuy: { title: 'Want to buy', kind: 'text', width: 13, aliases: ['wishlist', 'wishlisted'] },
  wantsReplay: { title: 'Want to replay', kind: 'text', width: 14, aliases: ['replay'] },
  favorite: { title: 'Favorite', kind: 'text', width: 10, aliases: ['favourite', 'favorites', 'fav'] },
  genre: {
    title: 'Genre',
    kind: 'text',
    width: 13,
    aliases: ['genres', 'category'],
    choices: genres,
    words: {
      'role-playing': 'rpg',
      'role playing': 'rpg',
      'role-playing (rpg)': 'rpg',
      jrpg: 'rpg',
      platform: 'platformer',
      platforming: 'platformer',
      'science fiction': 'scifi',
      sim: 'simulation',
      simulator: 'simulation',
      sport: 'sports',
      fps: 'shooter',
    },
  },
  releaseYear: {
    title: 'Release year',
    kind: 'number',
    width: 13,
    aliases: ['year', 'released', 'release date', 'year released'],
  },
  ownership: {
    title: 'Ownership',
    kind: 'text',
    width: 14,
    aliases: ['owned', 'own'],
    choices: ownerships,
    words: {
      owned: 'owned',
      own: 'owned',
      yes: 'owned',
      y: 'owned',
      x: 'owned',
      true: 'owned',
      sold: 'formerlyOwned',
    },
  },
  format: {
    title: 'Format',
    kind: 'text',
    width: 10,
    aliases: ['media', 'physical/digital', 'physical or digital'],
    choices: formats,
    words: { disc: 'physical', cartridge: 'physical', download: 'digital' },
  },
  store: {
    title: 'Store or place',
    kind: 'text',
    width: 16,
    aliases: ['store', 'storefront', 'bought from', 'service'],
  },
  region: { title: 'Region', kind: 'text', width: 10, aliases: [] },
  collections: {
    title: 'Collections',
    kind: 'text',
    width: 22,
    aliases: ['collection', 'tags', 'lists'],
  },
  isArchived: { title: 'Archived', kind: 'text', width: 10, aliases: [] },
  review: {
    title: 'Review',
    kind: 'text',
    width: 40,
    aliases: ['my review', 'notes', 'comments', 'thoughts'],
  },
  officialTitle: { title: 'Official title', kind: 'text', width: 24, aliases: ['full title'] },
};
const fields = Object.keys(columns) as GameField[];
const idColumn = 'App ID';
const lastPlayedColumn = 'Last played';
const switches = ['wantsToPlay', 'wantsToBuy', 'wantsReplay', 'favorite', 'isArchived'] as const;
const isSwitch = (field: GameField): field is (typeof switches)[number] =>
  (switches as readonly GameField[]).includes(field);
/** These say something about one copy of the game, not about the game. */
const copyFields = ['platform', 'region', 'releaseYear', 'ownership', 'format', 'store'] as const;

export const gamesSheet = 'Games';
/** A copy of the Games sheet, kept out of sight. It tells what was changed in Excel from what changed in the app since. */
export const originalSheet = 'As exported (keep this)';

export const valuesOf = (game: LibraryGame): GameValues => ({
  ...game,
  hours: game.playMinutes > 0 ? Math.round(game.playMinutes / 6) / 10 : null,
  isArchived: game.archivedAt !== null,
});

// Writing

function toCell(field: GameField, value: Value): SheetValue {
  if (value === null || value === false) return null;
  if (value === true) return 'Yes';
  if (Array.isArray(value)) return value.join('; ') || null;
  if (typeof value === 'object') return starsOf(value);
  return columns[field].choices?.[value] ?? value;
}

/** The Games sheet and the hidden copy of it. */
export function gameSheets(games: LibraryGame[], lastPlayed: (game: Game) => string | null): Sheet[] {
  const list: SheetColumn[] = [
    ...fields.map((field) => {
      const { title, kind, width, choices } = columns[field];
      return {
        title,
        kind,
        width,
        ...(choices && { choices: Object.values(choices) }),
        ...(isSwitch(field) && { choices: ['Yes'] }),
      };
    }),
    { title: lastPlayedColumn, kind: 'date', width: 13 },
    { title: idColumn, kind: 'text', width: 38, quiet: true },
  ];
  const rows = games.map((game) => {
    const values = valuesOf(game);
    // The player asked not to see how far this one is.
    if (game.hidesProgress) [values.story, values.overall] = [null, null];
    return [...fields.map((field) => toCell(field, values[field])), lastPlayed(game), game.id];
  });
  return [
    { name: gamesSheet, columns: list, rows },
    { name: originalSheet, columns: list, rows, hidden: true },
  ];
}

// Reading

type Table = {
  /** Which column each field is in. */
  places: Map<GameField, number>;
  idPlace: number;
  rows: ReadRow[];
  /** Headings the app has no use for. */
  unused: string[];
  /** Its time played is in minutes. */
  countsMinutes: boolean;
  /** Steam's number for a game is in it, and no platform. */
  isFromSteam: boolean;
};

const fold = (text: string) =>
  text.normalize('NFKC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** Lists made by a program often write play_time for "Play time". */
const foldHeading = (text: string) => fold(text.replace(/_/g, ' '));

/** Finds the row with the headings, which may be under a title or two, and which column holds what. */
function findTable(sheet: ReadSheet): Table | null {
  // The headings don't have to be on the first row: many lists have a title or a total above them.
  const at = sheet.rows
    .slice(0, 20)
    .findIndex(({ cells }) =>
      cells.some(
        (cell) =>
          cell &&
          [columns.title.title, ...columns.title.aliases].some(
            (name) => fold(name) === foldHeading(cell.text),
          ),
      ),
    );
  if (at < 0) return null;
  const headings = Array.from(sheet.rows[at].cells, (cell) => foldHeading(cell?.text ?? ''));
  const places = new Map<GameField, number>();
  const taken = new Set<number>();
  // Its own names go first, so "Platform" is never taken for something else.
  for (const names of [
    (field: GameField) => [columns[field].title],
    (field: GameField) => columns[field].aliases,
  ]) {
    for (const field of fields) {
      // Found under its own name already, so the other names aren't needed.
      if (places.has(field)) continue;
      for (const name of names(field)) {
        const place = headings.findIndex((heading, index) => heading === fold(name) && !taken.has(index));
        if (place < 0) continue;
        places.set(field, place);
        taken.add(place);
        break;
      }
    }
  }
  // Columns with a job of their own. The rest is what the player hears was left out.
  const idPlace = headings.indexOf(fold(idColumn));
  const steamPlace = headings.findIndex((heading) => ['appid', 'steam appid'].includes(heading));
  const unused = headings.flatMap((heading, index) =>
    heading &&
    !taken.has(index) &&
    index !== idPlace &&
    index !== steamPlace &&
    heading !== fold(lastPlayedColumn)
      ? [(sheet.rows[at].cells[index]?.text ?? '').trim()]
      : [],
  );
  if (!places.has('title')) return null;
  return {
    places,
    idPlace,
    rows: sheet.rows.slice(at + 1),
    unused,
    countsMinutes: inMinutes.includes(headings[places.get('hours') ?? -1]),
    isFromSteam: steamPlace >= 0 && !places.has('platform'),
  };
}

/** What one row says. A field that isn't here has no column, or a cell the app couldn't read. */
type Row = { number: number; id: string | null; values: Partial<GameValues> };
type Reading = { rows: Row[]; problems: string[]; notes: string[] };

type Habits = {
  /** What a full score is in this list. Null for a file of the app, where each cell speaks for itself. */
  bestScore: 5 | 10 | 100 | null;
  dayFirst: boolean;
  countsMinutes: boolean;
};

/** Lists disagree on what a full score is and on what 3/4/2026 means, so the whole column decides. */
function habitsOf({ places, idPlace, rows, countsMinutes }: Table, dayFirst: boolean): Habits {
  const cells = (field: GameField) => {
    const place = places.get(field);
    return place === undefined ? [] : rows.flatMap(({ cells: all }) => all[place] ?? []);
  };
  const best = Math.max(0, ...cells('rating').map(({ text }) => Number(text.replace(',', '.')) || 0));
  const days = cells('finishedOn').flatMap(({ text }) => {
    const [, first, second] = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}\b/.exec(text) ?? [];
    return first ? [[Number(first), Number(second)]] : [];
  });
  return {
    bestScore: idPlace >= 0 ? null : best <= 5 ? 5 : best <= 10 ? 10 : 100,
    dayFirst: days.some(([first]) => first > 12) || (dayFirst && !days.some(([, second]) => second > 12)),
    countsMinutes,
  };
}

/** Steam knows this about every game in it, and its lists don't say so. */
const steamCopy = {
  platform: 'PC',
  store: 'Steam',
  format: 'digital',
  ownership: 'owned',
} as const;

const unreadable = () => new ValidationError('');

/** A day from a cell. Excel keeps days as numbers, and other lists write them as words. */
function readDay({ text, number }: ReadCell, { dayFirst }: Habits): string | null {
  // Only the year, not a day in 1905.
  if (number !== null && number >= 1950 && number <= 2100) return String(number);
  if (number !== null) {
    const day = dayOfSerial(number);
    if (!day) throw unreadable();
    return parseDay(day);
  }
  const [, first, second, year] = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(text) ?? [];
  if (!year)
    return parseFinished(
      text
        .trim()
        .replace(/^(\d{4}-\d{1,2}-\d{1,2})[T ].*$/, '$1')
        .replace(/^(\d{4})\/(\d+)\/(\d+)$/, '$1-$2-$3'),
    );
  const [day, month] = dayFirst ? [first, second] : [second, first];
  return parseDay(`${year.length === 2 ? `20${year}` : year}-${month}-${day}`);
}

/** What a number is in, by how high the scores of its list go. */
const scales = { 5: 'stars', 10: 'ten', 100: 'hundred' } as const;

/** A rating as people write it: drawn stars, "8", "8.7", "87%" or "4 / 5". */
function readStars({ text }: ReadCell, { bestScore }: Habits): Rating | null {
  const drawn = /^\s*(★*)\s*(½?)\s*☆*\s*$/.exec(text);
  if (drawn) return makeRating(drawn[1].length + (drawn[2] ? 0.5 : 0), 'stars');
  const [, score, outOf] = /^\s*(\d+(?:[.,]\d+)?)\s*(?:\/\s*(\d+))?\s*$/.exec(text) ?? [];
  // "8 / 20" fits none of the app's scales, so it is read as a share of the best score.
  // The app's own column has stars in it, and a player can type 8.7 or 87% there as in the app.
  if (!score || !bestScore || outOf === '5' || outOf === '10' || outOf === '100') {
    return parseRating(text, 'stars');
  }
  const best = outOf ? Number(outOf) : bestScore;
  const share = Number(score.replace(',', '.')) / best;
  // Written this way round, so a share that isn't a number is refused too.
  if (!(share <= 1)) throw unreadable();
  return outOf ? makeRating(share * 100, 'hundred') : makeRating(share * best, scales[bestScore]);
}

function toHours(hours: number): number | null {
  if (!(hours >= 0 && hours <= 100_000)) throw unreadable();
  return Math.round(hours * 10) / 10 || null;
}

/**
 * Hours as people write them: "12", "12.5 h", "12h 30m" or "45 min". In a column that counts minutes, a
 * plain number is minutes.
 */
function readHours({ text, number }: ReadCell, { countsMinutes }: Habits): number | null {
  const [, h, m] =
    /^\s*(?:(\d+(?:[.,]\d+)?)\s*(?:h|hrs?|hours?)?)?\s*(?:(\d+)\s*(?:m|mins?|minutes?))?\s*$/i.exec(text) ??
    [];
  const minutes = number ?? (/^\s*\d+\s*$/.test(text) ? Number(text) : null);
  if (countsMinutes && minutes !== null) return toHours(minutes / 60);
  const hours = number ?? (h || m ? Number((h ?? '0').replace(',', '.')) + Number(m ?? 0) / 60 : NaN);
  return toHours(hours);
}

/**
 * One of the app's own choices, from its label or from another word people use for it. "Beaten" and
 * "completed" can both lead to the same play state.
 */
function readChoice(field: GameField, text: string): string {
  const { choices = {}, words = {} } = columns[field];
  const wanted = fold(text);
  const found =
    Object.keys(choices).find((key) => fold(choices[key]) === wanted) ??
    (Object.hasOwn(words, wanted) ? words[wanted] : undefined);
  if (!found) throw unreadable();
  return found;
}

/** Other lists often name several, and a game here has one: the first that the app knows. */
function readGenre(text: string): string {
  const all = text.split(/[,;|]/).filter((name) => name.trim());
  const { choices = {}, words = {} } = columns.genre;
  const isKnown = (name: string) =>
    Object.hasOwn(words, fold(name)) || Object.values(choices).some((choice) => fold(choice) === fold(name));
  return readChoice('genre', all.find(isKnown) ?? text);
}

function readShort(text: string): string | null {
  if (Array.from(text.trim()).length > maxDetailLength) throw unreadable();
  return text.trim() || null;
}

/** Throws a ValidationError for anything that isn't clear, and never guesses. */
function readValue(field: GameField, cell: ReadCell, habits: Habits): Value {
  const { text } = cell;
  switch (field) {
    case 'title':
      return parseGameTitle(text.replace(/\s*\n\s*/g, ' '));
    case 'officialTitle':
      return parseGameTitle(text);
    case 'story':
    case 'overall':
      // Excel can hold more decimals than the app keeps.
      return parsePercent(
        text.replace(/\d+[.,]\d{2,}/, (long) => String(Math.round(Number(long.replace(',', '.')) * 10) / 10)),
      );
    case 'rating':
      return readStars(cell, habits);
    case 'hours':
      return readHours(cell, habits);
    case 'finishedOn':
      return readDay(cell, habits);
    case 'releaseYear':
      if (cell.number !== null && cell.number > 10_000) return Number(readDay(cell, habits)?.slice(0, 4));
      return parseReleaseYear(/\b(?:19|20)\d{2}\b/.exec(text)?.[0] ?? text);
    case 'review':
      return parseReview(text);
    case 'collections': {
      const names = text
        .split(/[;\n]/)
        .filter((name) => name.trim())
        .map(parseCollectionName);
      return names.filter((name, index) => names.findIndex((other) => sameName(other, name)) === index);
    }
    case 'genre':
      return readGenre(text) as Value;
    case 'playState':
    case 'ownership':
    case 'format':
    case 'priority':
      return readChoice(field, text) as Value;
    case 'platform':
    case 'store':
    case 'region':
      return readShort(text);
    // What is left are the yes and no columns, such as Favorite.
    default: {
      if (/^(yes|y|true|x|1|✓|✔)$/.test(fold(text))) return true;
      if (/^(no|n|false|0|-)$/.test(fold(text))) return false;
      throw unreadable();
    }
  }
}

const withoutMarks = (title: string) => title.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim() || title;

const emptyOf = (field: GameField): Value =>
  isSwitch(field) ? false : field === 'collections' ? [] : field === 'playState' ? 'notStarted' : null;

/**
 * Reads every row into the values of a game. What can't be read goes on a list of problems and
 * stops nothing else.
 */
function readRows(table: Table, dayFirst: boolean): Reading {
  const habits = habitsOf(table, dayFirst);
  const reading: Reading = { rows: [], problems: [], notes: [] };
  if (habits.bestScore && habits.bestScore !== 5 && table.places.has('rating')) {
    reading.notes.push(
      `Scores go up to ${habits.bestScore} in this list, so ${habits.bestScore} is five stars.`,
    );
  }
  for (const { number, cells } of table.rows) {
    const values: Partial<GameValues> = table.isFromSteam ? { ...steamCopy } : {};
    const titleCell = cells[table.places.get('title')!];
    for (const [field, place] of table.places) {
      const cell = cells[place];
      if (!cell?.text.trim()) {
        if (field !== 'title') Object.assign(values, { [field]: emptyOf(field) });
        continue;
      }
      try {
        Object.assign(values, { [field]: readValue(field, cell, habits) });
        // Stores write DARK SOULS™, and nobody types that.
        if (field === 'title' && table.idPlace < 0) values.title = withoutMarks(values.title!);
        // A wish list often says so in the status.
        if (field === 'playState' && fold(cell.text) === 'wishlist') values.wantsToBuy = true;
        if (field === 'playState' && ['want to play', 'plan to play'].includes(fold(cell.text)))
          values.wantsToPlay = true;
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        const words = cell.text.trim();
        reading.problems.push(
          `Row ${number}${titleCell && field !== 'title' ? `, ${titleCell.text.trim()}` : ''}: ${columns[field].title} says “${words.length > 40 ? `${words.slice(0, 40)}…` : words}”`,
        );
      }
    }
    const id = table.idPlace < 0 ? null : cells[table.idPlace]?.text.trim() || null;
    if (values.title || id) reading.rows.push({ number, id, values });
    else if (!titleCell?.text.trim()) reading.problems.push(`Row ${number}: no title`);
  }
  return reading;
}

// Comparing

export type GameChange = {
  id: string;
  title: string;
  set: Partial<GameValues>;
  copies: CopyDetails[];
};
export type NewGame = {
  values: Partial<GameValues> & { title: string };
  copies: CopyDetails[];
};
export type ImportPlan = {
  added: NewGame[];
  changed: (GameChange & { lines: string[] })[];
  /** Games in the file that are already just like this. */
  same: number;
  /** Games in the file with something else in them than the journal, which keeps its own. */
  kept: number;
  /** Cells and rows that were left out, in words. */
  problems: string[];
  notes: string[];
  unused: string[];
};

/** Tells the games someone has played from the ones still waiting. */
export const wasPlayed = ({ values: { hours, playState } }: NewGame) =>
  Boolean(hours) || (playState ?? 'notStarted') !== 'notStarted';

const isRating = (value: Value | undefined): value is Rating =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Are two values the same to a player? The order of collections doesn't matter, and neither does the scale
 * a rating was typed in. "Nothing" and "not there" count as the same.
 */
const equal = (a: Value | undefined, b: Value | undefined) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((name) => b.some((other) => sameName(name, other)))
    : isRating(a) && isRating(b)
      ? a.score === b.score
      : (a ?? null) === (b ?? null);

const isEmpty = (field: GameField, value: Value | undefined) =>
  value === undefined || equal(value, emptyOf(field)) || value === null;

/** A value the way the page before importing shows it, such as "yes" or "80%". */
function inWords(field: GameField, value: Value | undefined): string {
  if (value === undefined || value === null || (Array.isArray(value) && value.length === 0)) return 'empty';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) return value.join('; ');
  if (isRating(value)) return describeStars(value);
  if (columns[field].kind === 'percent') return `${value}%`;
  const text = columns[field].choices?.[value] ?? String(value);
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

const describeChange = (field: GameField, from: Value | undefined, to: Value | undefined) =>
  `${columns[field].title}: ${inWords(field, from)} → ${inWords(field, to)}`;

/** The part of a row that is about the copy: its platform, store and so on. */
const toCopy = (values: Partial<GameValues>): CopyDetails => ({
  platform: values.platform ?? null,
  region: values.region ?? null,
  releaseYear: values.releaseYear ?? null,
  ownership: values.ownership ?? null,
  format: values.format ?? null,
  store: values.store ?? null,
});

const samePlatform = (a: string | null | undefined, b: string | null | undefined) =>
  sameName(a ?? '', b ?? '');

/** By both of its titles. Comparing every row with every game would take minutes for a long list. */
function byName(library: LibraryGame[]): Map<string, LibraryGame[]> {
  const found = new Map<string, LibraryGame[]>();
  for (const game of library) {
    for (const name of new Set([game.title, game.officialTitle ?? game.title].map(foldName))) {
      found.set(name, [...(found.get(name) ?? []), game]);
    }
  }
  return found;
}

/** A row the app wrote. Only what was changed in Excel counts, so newer notes in the app stay. */
function changesByPlayer(row: Row, original: Row | undefined, game: LibraryGame): Partial<GameValues> {
  const now = valuesOf(game);
  const set: Partial<GameValues> = {};
  for (const [name, value] of Object.entries(row.values)) {
    const field = name as GameField;
    const wasEmptied = isEmpty(field, value);
    if (original && field in original.values ? equal(value, original.values[field]) : wasEmptied) continue;
    if (field === 'hours' && original) {
      // Time played since the export stays on top.
      const hours = (now.hours ?? 0) + ((value as number | null) ?? 0) - (original.values.hours ?? 0);
      if (hours !== (now.hours ?? 0)) set.hours = Math.max(0, Math.round(hours * 10) / 10);
    } else if (!equal(value, now[field])) Object.assign(set, { [field]: value });
  }
  return set;
}

/** A row from some other list. It fills in what's empty and never replaces the player's own words. */
function fillsIn(values: Partial<GameValues>, game: Partial<GameValues>, skipsCopy: boolean) {
  const set: Partial<GameValues> = {};
  let differs = false;
  for (const [name, value] of Object.entries(values)) {
    const field = name as GameField;
    if (field === 'title' || isEmpty(field, value)) continue;
    if (skipsCopy && (copyFields as readonly GameField[]).includes(field)) continue;
    if (field === 'collections') {
      const has = game.collections ?? [];
      const more = values.collections!.filter((name) => !has.some((other) => sameName(other, name)));
      if (more.length > 0) set.collections = [...has, ...more];
    } else if (isEmpty(field, game[field])) Object.assign(set, { [field]: value });
    else if (!equal(value, game[field])) differs = true;
  }
  return { set, differs };
}

/** Says what bringing in a spreadsheet would do. Changes nothing, and never deletes a game. */
export function planImport(sheets: ReadSheet[], library: LibraryGame[], dayFirst: boolean): ImportPlan {
  const visible = sheets.filter(({ hidden }) => !hidden);
  // The app's own sheet first, then whichever other one has a Title column.
  const source = [...visible.filter(({ name }) => name === gamesSheet), ...visible].find(
    (sheet) => findTable(sheet) !== null,
  );
  const table = source && findTable(source);
  if (!table) {
    throw new ValidationError(
      'The app needs a column called Title, with a game on each row under it. Add one at the top and try again.',
    );
  }
  // Another sheet may be as long as it likes, such as the notes of a large journal.
  if (source.isCut) throw tooBig();
  const reading = readRows(table, dayFirst);
  if (reading.rows.length === 0) throw new ValidationError('There are no games in this spreadsheet.');
  // An exported file has a hidden sheet that says how everything was then. Comparing with it tells what the
  // player changed in Excel apart from what changed in the app since.
  const hiddenCopy = sheets.find(({ name }) => name === originalSheet);
  const originalTable = hiddenCopy && findTable(hiddenCopy);
  const originals = new Map(
    (originalTable ? readRows(originalTable, dayFirst).rows : []).map((row) => [row.id, row]),
  );

  const plan: ImportPlan = {
    added: [],
    changed: [],
    same: 0,
    kept: 0,
    problems: reading.problems,
    notes: reading.notes,
    unused: table.unused,
  };
  const byId = new Map(library.map((game) => [game.id, game]));
  const changes = new Map<string, GameChange>();
  const kept = new Set<string>();
  // The changes of one game are collected in one place, also when several rows are about it.
  const change = (game: LibraryGame) => {
    const found = changes.get(game.id) ?? { id: game.id, title: game.title, set: {}, copies: [] };
    changes.set(game.id, found);
    return found;
  };

  // Step 1: rows with an ID the journal knows are changes to that game.
  // Someone who copies a row to start a new game copies its ID too. The row with the old title keeps it.
  const owners = new Map<string, Row>();
  for (const row of reading.rows) {
    if (!row.id || !byId.has(row.id)) continue;
    const title = originals.get(row.id)?.values.title ?? byId.get(row.id)!.title;
    const other = owners.get(row.id);
    if (!other || (other.values.title !== title && row.values.title === title)) owners.set(row.id, row);
  }
  // What isn't the owner of its ID is treated like a row from any other list.
  const others: Row[] = [];
  for (const row of reading.rows) {
    if (!row.id || owners.get(row.id) !== row) {
      others.push(row);
      continue;
    }
    const game = byId.get(row.id)!;
    Object.assign(change(game).set, changesByPlayer(row, originals.get(row.id), game));
  }

  // Step 2: the other rows are matched by name, and by platform where one name fits several games.
  const named = byName(library);
  const added = new Map<string, NewGame>();
  for (const { number, values } of others) {
    const { title } = values;
    if (!title) continue;
    const matches = named.get(foldName(title)) ?? [];
    const onPlatform = values.platform
      ? matches.filter(({ copies }) => copies.some((copy) => samePlatform(copy.platform, values.platform)))
      : [];
    const game = onPlatform.length === 1 ? onPlatform[0] : matches.length === 1 ? matches[0] : undefined;
    // Guessing could write over the wrong game, so the player hears about it instead.
    if (!game && matches.length > 0) {
      plan.problems.push(
        `Row ${number}: you have more than one game called ${title}, so this row was left out`,
      );
      continue;
    }
    // A game the player has. A list may fill in what is empty and never writes over what is there.
    if (game) {
      const found = change(game);
      const now = { ...valuesOf(game), ...found.set };
      const hasPlatform = !values.platform || !now.platform || samePlatform(now.platform, values.platform);
      const { set, differs } = fillsIn(values, now, !hasPlatform);
      Object.assign(found.set, set);
      if (differs) kept.add(game.id);
      const isNewCopy = ![...game.copies, ...found.copies].some((copy) =>
        samePlatform(copy.platform, values.platform),
      );
      if (!hasPlatform && isNewCopy) found.copies.push(toCopy(values));
      continue;
    }
    // A new game. The second row with the same new name is another copy of it, not a second game.
    const twin = added.get(foldName(title));
    if (!twin) {
      added.set(foldName(title), { values: { ...values, title }, copies: [] });
      continue;
    }
    const first = twin.values.platform;
    const isOther =
      Boolean(values.platform && first) &&
      ![toCopy(twin.values), ...twin.copies].some((copy) => samePlatform(copy.platform, values.platform));
    if (isOther) twin.copies.push(toCopy(values));
    Object.assign(
      twin.values,
      fillsIn(values, twin.values, Boolean(first) && !samePlatform(first, values.platform)).set,
    );
  }

  // Step 3: say each change in words, for the page that asks before anything is saved.
  for (const found of changes.values()) {
    const now = valuesOf(byId.get(found.id)!);
    const lines = [
      ...(Object.keys(found.set) as GameField[]).map((field) =>
        describeChange(field, now[field], found.set[field]),
      ),
      ...found.copies.map(({ platform }) => `Another copy: ${platform}`),
    ];
    if (lines.length > 0) plan.changed.push({ ...found, lines });
    else if (!kept.has(found.id)) plan.same++;
  }
  plan.added = [...added.values()];
  // Lists from Steam have hours and no play state. Without this every played game would come in as one that
  // was never started.
  if (table.idPlace < 0 && !table.places.has('playState')) {
    const begun = plan.added.filter(({ values }) => values.hours);
    for (const { values } of begun) values.playState = 'started';
    if (begun.length > 0) {
      plan.notes.push(
        `This list doesn't say how far you got, so new games with time played come in as ${playStates.started}.`,
      );
    }
  }
  plan.kept = kept.size;
  return plan;
}
