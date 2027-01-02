/**
 * Writes the whole journal as one JSON file and puts such a file back. A restore replaces
 * everything, so it is checked first and the old journal is kept in a safety copy. A journal with too many
 * pictures for that gets the file in large-backup.ts, which holds the same text and each picture beside it.
 */

import { NewerJournalError, ValidationError } from '@/domain/basics/errors';
import { toParts } from '@/domain/journal/hidden';
import { describeSize } from '@/domain/pictures/photo';

import {
  firstSchema,
  flawsIn,
  isInFormat,
  tableOfHidden,
  tables,
  type Row,
  type Rows,
  type Table,
} from './backup-check';
import { pdfsOf, pieceName, toPackedPdfs, type PackedPdf, type PdfFiles } from './backup-pdfs';
import type { Database, Sql, SqlValue } from './database';
import {
  readLarge,
  writeLarge,
  type LargeFile,
  type PictureData,
  type PutPicture,
  type PutPiece,
} from './large-backup';
import type { RecordTools } from './record-tools';
import {
  changesFromStates,
  finishesFromStates,
  latestSchemaVersion,
  photosAndLinksToRuns,
  placesFromText,
  goalsFromSittings,
  sittingsFromPlays,
} from './migrations';

/** Never the app's name, which can still change. */
const formatName = 'game-journal-backup';
/** Version 2 adds the hashes. */
const formatVersion = 2;
/** A large one. Its picture rows have a SHA-256 where the picture was. */
const largeVersion = 3;
/** A large one with the PDFs of manuals and guides. */
const withPdfsVersion = 4;

/** A backup to read: its text, or the file when it is a large one. */
export type BackupSource = string | LargeFile;

type BackupTools = Pick<RecordTools, 'now' | 'digest'>;

type Backup = {
  format: typeof formatName;
  formatVersion: number;
  /** The journal format the rows came from. */
  schema: number;
  createdAt: string;
  counts: Record<string, number>;
  /** A SHA-256 of each table as it is written here. Missing in version 1. */
  hashes?: Record<string, string>;
  /** What was already wrong with the journal, so that its own backup is never refused for it. */
  flaws?: string[];
  /** Half-written text. Only in the copy that a restore keeps on the phone, never in a file that is shared. */
  drafts?: Row[];
  /** The PDFs that are in the file too. */
  pdfs?: PackedPdf[];
  tables: Rows;
};

/** How much is in a journal, for a look at two of them side by side. */
export type JournalCounts = Record<(typeof sideBySide)[number], number>;
export const sideBySide = ['games', 'entries', 'sessions', 'people', 'places', 'maps', 'photos'] as const;

export type BackupSummary = { createdAt: string } & JournalCounts;

const damaged = () => new ValidationError("This file is damaged or isn't a journal backup.");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The name under which the counts and the hashes have the drafts. */
const draftsName = 'drafts';

/**
 * Is this a row the database can take? A backup is a file from outside, so nothing in it is trusted unseen.
 */
const isRow = (value: unknown): value is Row =>
  isRecord(value) &&
  Object.values(value).every(
    (cell) =>
      cell === null || typeof cell === 'string' || (typeof cell === 'number' && Number.isFinite(cell)),
  );

/** Checks everything that can be checked without touching the journal. */
export function parseBackup(text: string, newest = formatVersion): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw damaged();
  }
  if (!isRecord(file) || file.format !== formatName) throw damaged();
  const { formatVersion: version, schema, createdAt, counts, hashes, flaws, drafts, tables: found } = file;
  const pdfs = file.pdfs === undefined ? undefined : toPackedPdfs(file.pdfs);
  if (typeof version !== 'number' || typeof schema !== 'number') throw damaged();
  if (version > newest || schema > latestSchemaVersion) {
    throw new NewerJournalError('This backup was made by a newer version of the app. Update the app first.');
  }
  if (!Number.isInteger(version) || version < 1) throw damaged();
  if (!Number.isInteger(schema) || schema < firstSchema) throw damaged();
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) throw damaged();
  // Only this version can have PDFs, and it says so even when there are none.
  if (pdfs === null || (pdfs !== undefined) !== (version === withPdfsVersion)) throw damaged();
  if (!isRecord(counts) || !isRecord(found) || (version >= 2 && !isRecord(hashes))) throw damaged();
  if (flaws !== undefined && !(Array.isArray(flaws) && flaws.every((flaw) => typeof flaw === 'string'))) {
    throw damaged();
  }

  const read = (name: string, rows: unknown): Row[] => {
    if (!Array.isArray(rows) || !rows.every(isRow) || rows.length !== counts[name]) throw damaged();
    if (isRecord(hashes) && version >= 2 && typeof hashes[name] !== 'string') throw damaged();
    return rows;
  };
  const known = new Set<string>(tables);
  // Leaving something out without a word would lose it.
  if (!Object.keys(found).every((name) => known.has(name))) throw damaged();
  const checked = {} as Rows;
  for (const table of tables) {
    // Only a table that came after this backup can be missing.
    const isLater = found[table] === undefined && counts[table] === undefined && !isInFormat(table, schema);
    checked[table] = isLater ? [] : read(table, found[table]);
  }
  const unfinished =
    drafts === undefined && counts[draftsName] === undefined ? undefined : read(draftsName, drafts);

  const { missing, mixed } = flawsIn(checked);
  // Before backups said what was wrong, only what is missing shows that a file isn't whole.
  const excused = new Set<unknown>(flaws ?? mixed);
  if (![...missing, ...mixed].every((flaw) => excused.has(flaw))) throw damaged();
  return {
    format: formatName,
    formatVersion: version,
    schema,
    createdAt,
    counts: counts as Backup['counts'],
    ...(isRecord(hashes) && { hashes: hashes as Backup['hashes'] }),
    ...(flaws && { flaws: flaws as string[] }),
    ...(unfinished && { drafts: unfinished }),
    ...(pdfs && { pdfs }),
    tables: checked,
  };
}

const scoresSince = 26;

/** Before that a rating was a number of half stars. The hashes are of the rows as they were. */
function withRatings(backup: Backup): Backup {
  if (backup.schema >= scoresSince) return backup;
  const convert = (rows: Row[]) =>
    rows.map(({ stars, ...row }) =>
      stars === undefined
        ? row
        : {
            ...row,
            score: typeof stars === 'number' ? stars * 100 : stars,
            score_as: stars === null ? null : 'stars',
          },
    );
  const { library_entries: entries, playthroughs } = backup.tables;
  return {
    ...backup,
    tables: {
      ...backup.tables,
      library_entries: convert(entries),
      playthroughs: convert(playthroughs),
    },
  };
}

/** Finds a change anywhere in the file, down to one letter or one dot of a photo. */
async function openBackup(
  text: string,
  digest: RecordTools['digest'],
  newest = formatVersion,
): Promise<Backup> {
  const backup = parseBackup(text, newest);
  const { hashes, drafts } = backup;
  if (backup.formatVersion < 2) return withRatings(backup);
  for (const table of tables) {
    // A table that came later has no hash, and no rows.
    if (hashes?.[table] === undefined) continue;
    if (hashes[table] !== (await digest(JSON.stringify(backup.tables[table])))) throw damaged();
  }
  if (drafts && hashes?.[draftsName] !== (await digest(JSON.stringify(drafts)))) throw damaged();
  return withRatings(backup);
}

/** One piece of a PDF in the backup. Only `eachPiece` uses it, which also checks it. */
type PieceOf = (pdf: PackedPdf, index: number) => Promise<Uint8Array>;

/** Gives every piece of a PDF to `take`, in order, each checked first. */
async function eachPiece(
  pdf: PackedPdf,
  pieceOf: PieceOf,
  files: PdfFiles,
  take: (piece: Uint8Array) => Promise<void> = async () => undefined,
): Promise<void> {
  let size = 0;
  for (const [index, hash] of pdf.pieces.entries()) {
    const piece = await pieceOf(pdf, index);
    if ((await files.digest(piece)) !== hash) throw damaged();
    size += piece.length;
    await take(piece);
  }
  if (size !== pdf.size) throw damaged();
}

/**
 * Opens a backup of either kind for as long as `work` takes. `dataOf` gives the picture of a row. In a
 * large one it is read and checked at that moment, so pictures nobody asked for are not checked yet.
 */
async function withBackup<T>(
  source: BackupSource,
  digest: RecordTools['digest'],
  work: (backup: Backup, dataOf: PictureData, pieceOf: PieceOf) => Promise<T>,
): Promise<T> {
  if (typeof source === 'string') {
    return work(
      await openBackup(source, digest),
      async (row) => row.data,
      async () => {
        throw damaged();
      },
    );
  }
  return readLarge(source, damaged, async (body, pictures) => {
    const backup = await openBackup(body, digest, withPdfsVersion);
    const pieces = (backup.pdfs ?? []).reduce((total, pdf) => total + pdf.pieces.length, 0);
    // A picture too many would be lost without a word.
    if (backup.formatVersion < largeVersion || backup.tables.pictures.length + pieces !== pictures.count) {
      throw damaged();
    }
    const dataOf = async (row: Row) => {
      const data = await pictures.find(row.id);
      if ((await digest(data)) !== row.data) throw damaged();
      return data;
    };
    return work(backup, dataOf, (pdf, index) => pictures.findPiece(pieceName(pdf.sha256, index)));
  });
}

/** Small copies and colors of a picture are worked out again when they are needed. */
const notSaved: Partial<Record<Table, string[]>> = { pictures: ['small', 'colors'] };

type Column = { name: string; dflt_value: string | null };

const everyColumn = (sql: Sql, table: Table) => sql.all<Column>(`PRAGMA table_info(${table})`);

/** The columns of a table that go in a backup. */
const columnsOf = async (sql: Sql, table: Table) =>
  (await everyColumn(sql, table)).filter(({ name }) => !notSaved[table]?.includes(name));

/** A row with a value left out would get an empty one without a word. An older format really has fewer. */
async function checkColumns(sql: Sql, backup: Backup): Promise<void> {
  for (const table of tables) {
    const needed = (await columnsOf(sql, table)).map(({ name }) => name);
    // Some older backups had the small copies in them as well.
    const known = new Set((await everyColumn(sql, table)).map(({ name }) => name));
    for (const row of backup.tables[table]) {
      const names = Object.keys(row);
      // Names go into the SQL, so only ones this journal has are allowed.
      if (names.length === 0 || !names.every((name) => known.has(name))) throw damaged();
      if (backup.schema === latestSchemaVersion && !needed.every((name) => name in row)) throw damaged();
    }
  }
}

const visible = (rows: Row[]) =>
  rows.filter((row) => row.deleted_at === null || row.deleted_at === undefined);

/** What is in a backup, in a few numbers, for the page that asks before it is restored. */
export const summarize = ({ createdAt, tables: rows }: Backup): BackupSummary => ({
  createdAt,
  ...countsOf((table) => visible(rows[table])),
});

const countsOf = (rowsOf: (table: (typeof sideBySide)[number]) => Row[]): JournalCounts => ({
  games: rowsOf('games').length,
  entries: rowsOf('entries').length,
  sessions: rowsOf('sessions').length,
  people: rowsOf('people').length,
  places: rowsOf('places').length,
  maps: rowsOf('maps').length,
  photos: rowsOf('photos').length,
});

/** What the preview counts, and in which words. */
const compared = {
  games: ['game', 'games'],
  playthroughs: ['playthrough', 'playthroughs'],
  entries: ['note or to-do', 'notes and to-dos'],
  sessions: ['stopping point', 'stopping points'],
  goings: ['next step', 'next steps'],
  people: ['character', 'characters'],
  places: ['place', 'places'],
  connections: ['connection', 'connections'],
  photos: ['photo', 'photos'],
  sketches: ['drawing', 'drawings'],
  maps: ['map', 'maps'],
  achievements: ['achievement', 'achievements'],
  events: ['event on a timeline', 'events on timelines'],
  reviews: ['set of thoughts', 'sets of thoughts'],
  script_parts: ['part of a script', 'parts of scripts'],
  links: ['link', 'links'],
  thoughts: ['note without a game', 'notes without a game'],
  collections: ['collection', 'collections'],
  own_tabs: ['tab you made', 'tabs you made'],
  plays: ['stretch of play time', 'stretches of play time'],
} as const satisfies Partial<Record<Table, readonly [string, string]>>;
type Compared = keyof typeof compared;

/** Kept with the game, so these have no row of their own to count. */
const notesPage = ['game’s Notes page', 'games’ Notes pages'] as const;
const gameDetails = ['game’s rating, progress or controls', 'games’ ratings, progress or controls'] as const;

/** Too small to name one by one, such as the order of a list. The page still says that something is different. */
const small: Partial<Record<Table, string[]>> = {
  entries: ['position'],
  script_parts: ['position'],
  events: ['position'],
  collections: ['position'],
  library_entries: [
    'sections',
    'tabs',
    'tab_order',
    'focus_tabs',
    'starting_tabs',
    'page_colors',
    'queue_position',
    'state_changed_at',
  ],
};
const stamps = ['created_at', 'updated_at', 'version'];

/** What restoring would do to the journal as it is now, in words such as "2 games, 1 photo". */
export type BackupPreview = BackupSummary & {
  /** The same counts for the journal on this device. */
  now: JournalCounts;
  /** PDFs of manuals and guides. Null where the app keeps none. */
  pdfs: PdfPreview | null;
  /** In the journal now and not in the backup, so these would go. */
  goes: string | null;
  /** The games among those. */
  gamesThatGo: string[];
  /** In the backup and not in the journal. */
  comesBack: string | null;
  /** Changed since the backup, so these would get their older version back. */
  getsOlder: string | null;
  /** Different in the backup, and not older there. */
  getsNewer: string | null;
  /** How many things have something hidden now that would show. */
  showsAgain: number;
  /** How many things show now and would have something hidden. */
  hidesAgain: number;
  /** Something half written is in the journal now, and only the copy on the phone would keep it. */
  hasDrafts: boolean;
  /** Something half written comes back with this copy. */
  bringsDrafts: boolean;
  /** False when anything at all is different, down to a setting or the order of a list. */
  isSame: boolean;
};

/** How the PDFs stand, by how many there are. */
export type PdfPreview = {
  /** In the file. */
  inFile: number;
  /** Those of the journal that are on this device now. */
  now: number;
  /** In the file and not on this device, so a restore brings them. */
  comes: number;
  /** The backup has their links, but they are neither in the file nor on this device. */
  missing: number;
};

/** Written by the app when it restores an older format, so a difference there isn't the player's. */
const filledIn: Partial<Record<Table, string[]>> = {
  entries: ['place_id', 'goal_at'],
  plays: ['sitting_id'],
  photos: ['playthrough_id'],
  links: ['playthrough_id'],
  scripts: ['name'],
};

type Both = { now: Row[]; then: Row[]; columns: string[]; later: string[] };

/** Both sides of a table with the same columns. What an older format doesn't have is what a restore would put there. */
async function bothSides(sql: Sql, backup: Backup, table: Table): Promise<Both> {
  // A picture never changes once it is saved.
  const all = table === 'pictures' ? [{ name: 'id', dflt_value: null }] : await columnsOf(sql, table);
  const columns = all.map(({ name }) => name);
  const now = await sql.all<Row>(`SELECT ${columns.join(', ')} FROM ${table}`);
  const [sample] = backup.tables[table];
  const later = sample ? all.filter(({ name }) => !(name in sample)) : [];
  const empty: Row = {};
  for (const { name, dflt_value: usual } of later) {
    empty[name] = (await sql.first<{ value: SqlValue }>(`SELECT ${usual ?? 'NULL'} AS value`))!.value;
  }
  const then = later.length
    ? backup.tables[table].map((row) => ({ ...empty, ...row }))
    : backup.tables[table];
  return { now, then, columns, later: later.map(({ name }) => name) };
}

/** Compares every row. */
function isSameTable({ now, then, columns }: Both): boolean {
  if (now.length !== then.length) return false;
  const written = (rows: Row[]) => rows.map((row) => JSON.stringify(columns.map((name) => row[name]))).sort();
  const [mine, theirs] = [written(now), written(then)];
  return mine.every((row, at) => row === theirs[at]);
}

/** Leaves out what another line already counts, such as time a stopping point holds. */
const isCounted = (table: Compared, row: Row) =>
  (table !== 'plays' || row.session_id === null) && (table !== 'thoughts' || row.entry_id === null);

/** The parts of each thing that are hidden right now, leaving out what was unlocked for this playthrough. */
function hiddenIn(hidden: Row[], playthroughs: Row[]): Map<string, { row: Row; parts: string[] }> {
  const current = new Set(playthroughs.filter((run) => run.is_current === 1).map(({ id }) => id));
  return new Map(
    hidden
      .filter((row) => row.shown_in === null || !current.has(row.shown_in))
      .map((row) => [`${row.record}/${row.record_id}`, { row, parts: toParts(String(row.parts)) }]),
  );
}

/** What a restore would do, in words, before anyone agrees to it. */
async function compare(sql: Sql, backup: Backup, files: PdfFiles | null): Promise<BackupPreview> {
  await checkColumns(sql, backup);
  const sides = {} as Record<Table, Both>;
  for (const table of tables) sides[table] = await bothSides(sql, backup, table);

  const [goes, comesBack, getsOlder, getsNewer]: string[][] = [[], [], [], []];
  const count = (list: string[], number: number, words: readonly [string, string]) => {
    if (number > 0) list.push(`${number} ${words[number === 1 ? 0 : 1]}`);
  };
  const shown = (side: 'now' | 'then', table: Table) =>
    new Set(visible(sides[table][side]).map(({ id }) => id));
  const [gamesNow, gamesThen] = [shown('now', 'games'), shown('then', 'games')];

  /** Counts the rows that say something else, by which side was saved last. */
  const countChanged = (
    pairs: (readonly [Row, Row])[],
    names: string[],
    words: readonly [string, string],
  ) => {
    const changed = pairs.filter(([now, then]) => names.some((name) => now[name] !== then[name]));
    const isOlder = ([now, then]: readonly [Row, Row]) => String(now.updated_at) > String(then.updated_at);
    count(getsOlder, changed.filter(isOlder).length, words);
    count(getsNewer, changed.filter((pair) => !isOlder(pair)).length, words);
  };
  const telling = (table: Table) => {
    const { columns, later } = sides[table];
    const silent = [
      ...stamps,
      ...(small[table] ?? []),
      ...(filledIn[table] ?? []).filter((name) => later.includes(name)),
    ];
    return columns.filter((name) => !silent.includes(name));
  };

  let gamesThatGo: string[] = [];
  for (const table of Object.keys(compared) as Compared[]) {
    // A playthrough that comes or goes with its game isn't worth a line of its own.
    const isTold = (row: Row) =>
      isCounted(table, row) &&
      (table !== 'playthroughs' || (gamesNow.has(row.game_id) && gamesThen.has(row.game_id)));
    const now = visible(sides[table].now).filter(isTold);
    const then = new Map(
      visible(sides[table].then)
        .filter(isTold)
        .map((row) => [row.id, row]),
    );
    const ids = new Set(now.map(({ id }) => id));
    const missing = now.filter(({ id }) => !then.has(id));
    if (table === 'games') gamesThatGo = missing.map(({ title }) => String(title));
    count(goes, missing.length, compared[table]);
    count(comesBack, [...then.keys()].filter((id) => !ids.has(id)).length, compared[table]);
    const pairs = now.flatMap((row) => {
      const other = then.get(row.id);
      return other ? [[row, other] as const] : [];
    });
    countChanged(pairs, telling(table), compared[table]);
  }

  const details = new Map(sides.library_entries.then.map((row) => [row.game_id, row]));
  const games = sides.library_entries.now.flatMap((row) => {
    const other = details.get(row.game_id);
    return other && gamesNow.has(row.game_id) && gamesThen.has(row.game_id) ? [[row, other] as const] : [];
  });
  countChanged(games, ['notes'], notesPage);
  countChanged(
    games,
    telling('library_entries').filter((name) => name !== 'notes'),
    gameDetails,
  );

  const hiddenNow = hiddenIn(sides.hidden_parts.now, sides.playthroughs.now);
  const hiddenThen = hiddenIn(sides.hidden_parts.then, sides.playthroughs.then);
  /** Things with a part hidden in one and not in the other, that are there to be seen in the other. */
  const uncovered = (from: typeof hiddenNow, to: typeof hiddenNow, side: 'now' | 'then') =>
    [...from].filter(([key, { row, parts }]) => {
      const table = tableOfHidden[String(row.record)];
      if (!table || !shown(side, table).has(row.record_id)) return false;
      return parts.some((part) => !to.get(key)?.parts.includes(part));
    }).length;

  const words = (list: string[]) => list.join(', ') || null;
  return {
    ...summarize(backup),
    now: countsOf((table) => visible(sides[table].now)),
    pdfs: files && comparePdfs(files, backup, sides.links.now),
    goes: words(goes),
    gamesThatGo,
    comesBack: words(comesBack),
    getsOlder: words(getsOlder),
    getsNewer: words(getsNewer),
    showsAgain: uncovered(hiddenNow, hiddenThen, 'then'),
    hidesAgain: uncovered(hiddenThen, hiddenNow, 'now'),
    hasDrafts: (await readDrafts(sql)).length > 0,
    bringsDrafts: Boolean(backup.drafts?.length),
    isSame: tables.every((table) => isSameTable(sides[table])),
  };
}

function comparePdfs(files: PdfFiles, backup: Backup, linksNow: Row[]): PdfPreview {
  const isHere = (sha256: string) => files.size(sha256) !== null;
  const packed = new Set((backup.pdfs ?? []).map(({ sha256 }) => sha256));
  return {
    inFile: packed.size,
    now: pdfsOf(linksNow).filter(isHere).length,
    comes: [...packed].filter((sha256) => !isHere(sha256)).length,
    missing: pdfsOf(backup.tables.links).filter((sha256) => !packed.has(sha256) && !isHere(sha256)).length,
  };
}

/**
 * Kept with the drafts, because it is only about this phone: the name of the copy a restore made.
 * It is saved together with the restored journal, so it is there only when the restore went through.
 */
const copyKey = 'restore/copy';

const readDrafts = (sql: Sql) =>
  sql.all<Row>('SELECT key, body, updated_at FROM drafts WHERE key <> ? ORDER BY key', copyKey);

/**
 * How many letters of pictures fit in one backup. The iPhone's JavaScript can't hold a text of more than
 * 268 million letters, and a backup is one text. The rest is room for all the words.
 */
export const mostPictures = 250_000_000;

/** How many letters the pictures of this journal have. Knows it without reading them. */
async function pictureSize(sql: Sql): Promise<number> {
  const row = await sql.first<{ bytes: number }>(
    'SELECT coalesce(sum(octet_length(data)), 0) AS bytes FROM pictures',
  );
  return row?.bytes ?? 0;
}

/** Says so before anything is read, because trying again would never help. */
async function checkRoom(sql: Sql, most: number): Promise<void> {
  const bytes = await pictureSize(sql);
  if (bytes <= most) return;
  throw new ValidationError(
    `One backup file has room for ${describeSize(most)} of pictures, and this journal has ` +
      `${describeSize(bytes)}. Delete some large ones in Options, under Photos, and then forever in Deleted.`,
  );
}

/** The rows of the pictures with a SHA-256 in place of each picture, which goes to `put`. One at a time. */
async function readPictures(
  sql: Sql,
  columns: string[],
  digest: RecordTools['digest'],
  put: PutPicture,
): Promise<Row[]> {
  const rows = await sql.all<Row>(
    `SELECT ${columns.filter((name) => name !== 'data').join(', ')} FROM pictures ORDER BY rowid`,
  );
  for (const row of rows) {
    const { data } = (await sql.first<{ data: string }>('SELECT data FROM pictures WHERE id = ?', row.id))!;
    await put(row.id, data);
    row.data = await digest(data);
  }
  return rows;
}

/** Puts every PDF of the journal that is on this device in the file, and says what went in. */
async function packPdfs(links: Row[], files: PdfFiles, putPiece: PutPiece): Promise<PackedPdf[]> {
  const packed: PackedPdf[] = [];
  for (const sha256 of pdfsOf(links)) {
    if (files.size(sha256) === null) continue;
    const pdf: PackedPdf = { sha256, size: 0, pieces: [] };
    await files.read(sha256, async (piece) => {
      await putPiece(pieceName(sha256, pdf.pieces.length), piece);
      pdf.pieces.push(await files.digest(piece));
      pdf.size += piece.length;
    });
    packed.push(pdf);
  }
  return packed;
}

/**
 * Everything as of one moment. Includes deleted records, which can still be brought back. With `put` it is
 * for a large backup, and the pictures go there.
 */
async function readAll(
  sql: Sql,
  { now, digest }: BackupTools,
  { withDrafts = false, put }: { withDrafts?: boolean; put?: PutPicture } = {},
): Promise<Backup> {
  const rows = {} as Rows;
  const counts: Record<string, number> = {};
  const hashes: Record<string, string> = {};
  const createdAt = now().toISOString();
  for (const table of tables) {
    const columns = (await columnsOf(sql, table)).map(({ name }) => name);
    rows[table] =
      put && table === 'pictures'
        ? await readPictures(sql, columns, digest, put)
        : await sql.all<Row>(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY rowid`);
    counts[table] = rows[table].length;
    hashes[table] = await digest(JSON.stringify(rows[table]));
  }
  const drafts = withDrafts ? await readDrafts(sql) : undefined;
  if (drafts) {
    counts[draftsName] = drafts.length;
    hashes[draftsName] = await digest(JSON.stringify(drafts));
  }
  const { missing, mixed } = flawsIn(rows);
  return {
    format: formatName,
    formatVersion: put ? largeVersion : formatVersion,
    schema: latestSchemaVersion,
    createdAt,
    counts,
    hashes,
    flaws: [...missing, ...mixed],
    ...(drafts && { drafts }),
    tables: rows,
  };
}

/** Empties every table and fills it from the backup. */
async function replaceAll(sql: Sql, backup: Backup, dataOf: PictureData): Promise<void> {
  await checkColumns(sql, backup);
  // To-dos can point at discoveries that come later in the file.
  await sql.exec('PRAGMA defer_foreign_keys = ON');
  // A discovery can't be deleted while a to-do still points at it.
  await sql.exec(
    'UPDATE entries SET source_id = NULL, parent_id = NULL; UPDATE places SET parent_id = NULL;',
  );
  for (const table of [...tables].reverse()) await sql.exec(`DELETE FROM ${table}`);
  await sql.exec('DELETE FROM drafts');
  for (const table of tables) {
    for (const row of backup.tables[table]) {
      const columns = Object.keys(row);
      await sql.run(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        ...(await Promise.all(
          columns.map((name) => (table === 'pictures' && name === 'data' ? dataOf(row) : row[name])),
        )),
      );
    }
  }
  // Before format 7 a place was only text.
  if (backup.schema < 7) await sql.exec(placesFromText);
  if (backup.schema < 9) await sql.exec(sittingsFromPlays);
  // Before format 17 these had no playthrough. Later ones already say, and a picture of the controls has none.
  if (backup.schema < 17) await sql.exec(photosAndLinksToRuns);
  if (backup.schema < 25) await sql.exec(changesFromStates);
  if (backup.schema < 29) await sql.exec(finishesFromStates);
  if (backup.schema < 36) await sql.exec(goalsFromSittings);
  if ((await sql.all('PRAGMA foreign_key_check')).length > 0) throw damaged();
  // An older journal would undo everything on the player's other devices, so they are asked first.
  await sql.exec(
    `INSERT OR REPLACE INTO sync_state (key, value)
     SELECT 'paused', 'restored' FROM sync_state WHERE key = 'secret'`,
  );
  // Only a copy of this phone's own journal has any. What was half written in the replaced one stays out.
  for (const { key, body, updated_at: at } of backup.drafts ?? []) {
    if (key === copyKey) continue;
    await sql.run('INSERT INTO drafts (key, body, updated_at) VALUES (?, ?, ?)', key, body, at);
  }
}

/** Where the journal that a restore replaces is kept. There is one, and at most one more on its way in. */
export type SafetyCopies = {
  /** Writes a new one next to the one that is there, checks it, and gives its name. */
  stage: (text: string) => Promise<string>;
  /** The names of those that were staged and are still waiting. */
  staged: () => string[] | Promise<string[]>;
  /** Puts a staged one in the place of the earlier one. */
  promote: (name: string) => Promise<void>;
  /** Fine when it isn't there. */
  drop: (name: string) => void | Promise<void>;
  /** The same for a journal that only fits in a large file. Missing where those can't be made. */
  large?: {
    /** `write` fills the new file. */
    stage: (write: (file: LargeFile) => Promise<void>) => Promise<string>;
    /** One that was staged, also after it took the place of the earlier one. */
    read: (name: string) => LargeFile;
  };
};

/** Making a backup, checking one, restoring it and undoing that. */
export function createBackupRepository(
  db: Database,
  tools: BackupTools,
  most = mostPictures,
  pdfs: PdfFiles | null = null,
) {
  /**
   * Finishes what a restore began with its copy. Until the restored journal is saved, the earlier copy
   * is the only way back to what it holds, so it is replaced only after that. The app can stop at any
   * point, and this then picks it up from there.
   */
  async function settle(copies: SafetyCopies): Promise<void> {
    const row = await db.read((sql) =>
      sql.first<{ body: string }>('SELECT body FROM drafts WHERE key = ?', copyKey),
    );
    for (const name of await copies.staged()) {
      if (name === row?.body) await copies.promote(name);
      // That restore didn't go through, so the journal itself still has everything in it.
      else await copies.drop(name);
    }
    if (row) await db.quietTransaction((sql) => sql.run('DELETE FROM drafts WHERE key = ?', copyKey));
  }

  /** Fills a large file with the journal as it is in this transaction. */
  const fill = (sql: Sql, file: LargeFile, withDrafts: boolean, files: PdfFiles | null = null) =>
    writeLarge(file, async (put, putPiece) => {
      const backup = await readAll(sql, tools, { withDrafts, put });
      if (!files) return JSON.stringify(backup);
      const packed = await packPdfs(backup.tables.links, files, putPiece);
      return JSON.stringify({ ...backup, formatVersion: withPdfsVersion, pdfs: packed });
    });

  /**
   * Brings the PDFs in a backup that aren't on this device, and says which. They are only files that nothing
   * points at yet, so this comes before the journal is replaced. Files that are here already stay.
   */
  async function unpack(backup: Backup, pieceOf: PieceOf, files: PdfFiles, added: string[]) {
    for (const pdf of backup.pdfs ?? []) {
      if (files.size(pdf.sha256) !== null) continue;
      await files.add(pdf.sha256, (put) => eachPiece(pdf, pieceOf, files, put));
      added.push(pdf.sha256);
    }
  }

  /** SQLite refuses values the journal could never hold, and then it is the file that is wrong. */
  const explain = (error: unknown) =>
    /constraint|datatype|cannot store/i.test(String(error)) ? damaged() : error;

  return {
    /** True when the pictures are too many for `create`, so that only `createLarge` has room for them. */
    isLarge: (): Promise<boolean> => db.read(async (sql) => (await pictureSize(sql)) > most),

    /** The whole journal as text, ready to save as a file. */
    create: (): Promise<string> =>
      db.quietTransaction(async (sql) => {
        await checkRoom(sql, most);
        return JSON.stringify(await readAll(sql, tools));
      }),

    /** The whole journal in a large file, which has to be new. The PDFs only go along when asked. */
    createLarge: (file: LargeFile, { withPdfs = false } = {}): Promise<void> =>
      db.quietTransaction((sql) => fill(sql, file, false, withPdfs ? pdfs : null)),

    /** How much is in the journal now, counted as in `preview`. */
    counts: (): Promise<JournalCounts> =>
      db.read(async (sql) => {
        const counts = {} as JournalCounts;
        for (const table of sideBySide) {
          const row = await sql.first<{ rows: number }>(
            `SELECT count(*) AS rows FROM ${table} WHERE deleted_at IS NULL`,
          );
          counts[table] = row?.rows ?? 0;
        }
        return counts;
      }),

    /** How many PDFs of this journal are on this device, and how many bytes they have. Null where none are kept. */
    pdfRoom: async (): Promise<{ count: number; bytes: number } | null> => {
      if (!pdfs) return null;
      const links = await db.read((sql) => sql.all<Row>('SELECT url FROM links'));
      const sizes = pdfsOf(links).flatMap((sha256) => pdfs.size(sha256) ?? []);
      return { count: sizes.length, bytes: sizes.reduce((total, size) => total + size, 0) };
    },

    /** Checks the whole file and says what restoring it would change. Changes nothing. */
    preview: (source: BackupSource): Promise<BackupPreview> =>
      withBackup(source, tools.digest, async (backup, dataOf, pieceOf) => {
        for (const row of backup.tables.pictures) await dataOf(row);
        if (pdfs) for (const pdf of backup.pdfs ?? []) await eachPiece(pdf, pieceOf, pdfs);
        return db.read((sql) => compare(sql, backup, pdfs));
      }),

    settle,

    /**
     * Replaces the journal with a backup, completely or not at all. Returns the journal it replaced,
     * with what was half written, so that can be undone. `copies` keeps that somewhere safe as well,
     * and nothing is replaced if it can't.
     */
    async restore(source: BackupSource, copies?: SafetyCopies): Promise<BackupSource> {
      const added: string[] = [];
      try {
        const before = await withBackup(source, tools.digest, async (backup, dataOf, pieceOf) => {
          if (copies) await settle(copies);
          if (pdfs) await unpack(backup, pieceOf, pdfs, added);
          return db.transaction(async (sql): Promise<BackupSource> => {
            const large = (await pictureSize(sql)) > most ? copies?.large : undefined;
            if (!large) await checkRoom(sql, most);
            let old: BackupSource;
            let name: string | undefined;
            if (large) {
              name = await large.stage((file) => fill(sql, file, true));
              old = large.read(name);
            } else old = JSON.stringify(await readAll(sql, tools, { withDrafts: true }));
            await replaceAll(sql, backup, dataOf);
            if (copies) {
              // Last, so a file that turns out not to fit never gets this far. A large one has to come
              // first, because it is never whole in memory. If the rest fails, it is dropped below.
              name ??= await copies.stage(String(old));
              await sql.run(
                'INSERT INTO drafts (key, body, updated_at) VALUES (?, ?, ?)',
                copyKey,
                name,
                tools.now().toISOString(),
              );
            }
            return old;
          });
        });
        // The journal is restored by now. A copy that can't take its place yet does so the next time.
        // Only once the source is closed, because it can be the earlier copy itself.
        if (copies) await settle(copies).catch(() => undefined);
        return before;
      } catch (error) {
        await pdfs?.drop(added).catch(() => undefined);
        if (copies) await settle(copies).catch(() => undefined);
        throw explain(error);
      }
    },

    /** Undoes a restore with what it returned. The journal that goes is the one from the backup, so it isn't kept. */
    async putBack(source: BackupSource): Promise<void> {
      try {
        await withBackup(source, tools.digest, (backup, dataOf) =>
          db.transaction((sql) => replaceAll(sql, backup, dataOf)),
        );
      } catch (error) {
        throw explain(error);
      }
    },
  };
}

export type BackupRepository = ReturnType<typeof createBackupRepository>;
