import { NewerJournalError, ValidationError } from '@/domain/errors';

import type { Database, Sql, SqlValue } from './database';
import type { RecordTools } from './games';
import { latestSchemaVersion, photosAndLinksToRuns, placesFromText, sittingsFromPlays } from './migrations';

/** Never the app's name, which can still change. */
const formatName = 'game-journal-backup';
/** Version 2 adds the hashes. */
const formatVersion = 2;

/** Parents before children, so links are valid as rows go in. Drafts stay on the phone. */
const tables = [
  'pictures',
  'games',
  'editions',
  'library_entries',
  'collections',
  'collection_games',
  'playthroughs',
  'places',
  'people',
  'memberships',
  'own_tabs',
  'entries',
  'entry_people',
  'entry_places',
  'entry_discoveries',
  'reminders',
  'connections',
  'connection_entries',
  'boards',
  'board_cards',
  'thoughts',
  'photos',
  'maps',
  'pins',
  'achievements',
  'reviews',
  'sessions',
  'sittings',
  'sitting_goals',
  'plays',
  'links',
  'hidden_parts',
  'settings',
] as const;
type Table = (typeof tables)[number];
type Row = Record<string, SqlValue>;

type BackupTools = Pick<RecordTools, 'now' | 'digest'>;

export type Backup = {
  format: typeof formatName;
  formatVersion: number;
  /** The journal format the rows came from. */
  schema: number;
  createdAt: string;
  counts: Record<string, number>;
  /** A SHA-256 of each table as it is written here. Missing in version 1. */
  hashes?: Record<string, string>;
  tables: Record<Table, Row[]>;
};

export type BackupSummary = { createdAt: string; games: number; entries: number; sessions: number };

const damaged = () => new ValidationError("This file is damaged or isn't a journal backup.");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isRow = (value: unknown): value is Row =>
  isRecord(value) &&
  Object.values(value).every(
    (cell) =>
      cell === null || typeof cell === 'string' || (typeof cell === 'number' && Number.isFinite(cell)),
  );

/** Checks everything that can be checked without touching the journal. */
export function parseBackup(text: string): Backup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw damaged();
  }
  if (!isRecord(file) || file.format !== formatName) throw damaged();
  const { formatVersion: version, schema, createdAt, counts, hashes, tables: found } = file;
  if (typeof version !== 'number' || typeof schema !== 'number') throw damaged();
  if (version > formatVersion || schema > latestSchemaVersion) {
    throw new NewerJournalError('This backup was made by a newer version of the app. Update the app first.');
  }
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) throw damaged();
  if (!isRecord(counts) || !isRecord(found) || (version >= 2 && !isRecord(hashes))) throw damaged();

  const checked = {} as Record<Table, Row[]>;
  for (const table of tables) {
    // An older backup may not have a table that came later.
    const rows = found[table] ?? [];
    if (!Array.isArray(rows) || !rows.every(isRow) || rows.length !== (counts[table] ?? 0)) throw damaged();
    checked[table] = rows;
  }
  return {
    format: formatName,
    formatVersion: version,
    schema,
    createdAt,
    counts: counts as Backup['counts'],
    ...(isRecord(hashes) && { hashes: hashes as Backup['hashes'] }),
    tables: checked,
  };
}

/** Finds a change anywhere in the file, down to one letter or one dot of a photo. */
async function openBackup(text: string, digest: RecordTools['digest']): Promise<Backup> {
  const backup = parseBackup(text);
  if (backup.formatVersion < 2) return backup;
  for (const table of tables) {
    const saved = backup.hashes?.[table];
    // An older backup has no hash for a table that came later.
    if (saved === undefined && backup.tables[table].length === 0) continue;
    if (saved !== (await digest(JSON.stringify(backup.tables[table])))) throw damaged();
  }
  return backup;
}

const visible = (rows: Row[]) =>
  rows.filter((row) => row.deleted_at === null || row.deleted_at === undefined);

export const summarize = ({ createdAt, tables: rows }: Backup): BackupSummary => ({
  createdAt,
  games: visible(rows.games).length,
  entries: visible(rows.entries).length,
  sessions: visible(rows.sessions).length,
});

const compared = {
  games: ['game', 'games'],
  entries: ['note or to-do', 'notes and to-dos'],
  sessions: ['stopping point', 'stopping points'],
  people: ['character', 'characters'],
  places: ['place', 'places'],
  connections: ['connection', 'connections'],
  photos: ['photo', 'photos'],
  maps: ['map', 'maps'],
  achievements: ['achievement', 'achievements'],
  reviews: ['set of thoughts', 'sets of thoughts'],
  links: ['link', 'links'],
  thoughts: ['thought in the Inbox', 'thoughts in the Inbox'],
  collections: ['collection', 'collections'],
  own_tabs: ['tab you made', 'tabs you made'],
  plays: ['stretch of play time', 'stretches of play time'],
  // Has no id of its own, and comes and goes with its game.
  library_entries: ['game’s Notes page, stars or progress', 'games’ Notes page, stars or progress'],
} as const;

/** What restoring would do to the journal as it is now, in words such as "2 games, 1 photo". */
export type BackupPreview = BackupSummary & {
  photos: number;
  /** In the journal now and not in the backup, so these would go. */
  goes: string | null;
  /** The games among those. */
  gamesThatGo: string[];
  /** In the backup and not in the journal. */
  comesBack: string | null;
  /** Changed since the backup, so these would get their older version back. */
  getsOlder: string | null;
  /** False when anything at all is different, down to a setting or the order of a list. */
  isSame: boolean;
};

/** Compares every row. A backup from an older format only says something about the columns it has. */
async function isSameAs(sql: Sql, backup: Backup): Promise<boolean> {
  for (const table of tables) {
    const then = backup.tables[table];
    const now = await sql.all<Row>(
      // A picture never changes once it is saved.
      `SELECT ${table === 'pictures' ? 'id' : '*'} FROM ${table}`,
    );
    if (now.length !== then.length) return false;
    if (then.length === 0) continue;
    const columns = Object.keys(now[0]).filter((name) => name in then[0]);
    const written = (rows: Row[]) =>
      rows.map((row) => JSON.stringify(columns.map((name) => row[name]))).sort();
    const [mine, theirs] = [written(now), written(then)];
    if (mine.some((row, at) => row !== theirs[at])) return false;
  }
  return true;
}

/** Leaves out what another line already counts, such as time a stopping point holds. */
const isCounted = (table: keyof typeof compared, row: Row) =>
  (table !== 'plays' || row.session_id === null) && (table !== 'thoughts' || row.entry_id === null);

async function compare(sql: Sql, backup: Backup): Promise<BackupPreview> {
  const [goes, comesBack, getsOlder]: string[][] = [[], [], []];
  let gamesThatGo: string[] = [];
  const more: Partial<Record<Table, string>> = {
    games: ', title',
    plays: ', session_id',
    thoughts: ', entry_id',
  };
  const shownGames = new Set(visible(backup.tables.games).map(({ id }) => id));
  for (const table of Object.keys(compared) as (keyof typeof compared)[]) {
    const isDetails = table === 'library_entries';
    const now = (
      await sql.all<Row>(
        isDetails
          ? `SELECT game_id AS id, library_entries.updated_at FROM library_entries
             JOIN games ON games.id = game_id AND games.deleted_at IS NULL`
          : `SELECT id, updated_at${more[table] ?? ''} FROM ${table} WHERE deleted_at IS NULL`,
      )
    ).filter((row) => isDetails || isCounted(table, row));
    const then = new Map(
      visible(backup.tables[table])
        .filter((row) => isDetails || isCounted(table, row))
        .map((row) => [isDetails ? row.game_id : row.id, row]),
    );
    const ids = new Set(now.map(({ id }) => id));
    const count = (list: string[], number: number) => {
      if (number > 0) list.push(`${number} ${compared[table][number === 1 ? 0 : 1]}`);
    };
    const missing = now.filter(({ id }) => !then.has(id));
    if (table === 'games') gamesThatGo = missing.map(({ title }) => String(title));
    if (!isDetails) {
      count(goes, missing.length);
      count(comesBack, [...then.keys()].filter((id) => !ids.has(id)).length);
    }
    count(
      getsOlder,
      now.filter(
        ({ id, updated_at: at }) =>
          (!isDetails || shownGames.has(id)) && String(at) > String(then.get(id)?.updated_at ?? at),
      ).length,
    );
  }
  const words = (list: string[]) => list.join(', ') || null;
  return {
    ...summarize(backup),
    photos: visible(backup.tables.photos).length,
    goes: words(goes),
    gamesThatGo,
    comesBack: words(comesBack),
    getsOlder: words(getsOlder),
    isSame: await isSameAs(sql, backup),
  };
}

/** Everything as of one moment. Includes deleted records, which can still be brought back. */
async function readAll(sql: Sql, { now, digest }: BackupTools): Promise<Backup> {
  const rows = {} as Record<Table, Row[]>;
  const counts: Record<string, number> = {};
  const hashes: Record<string, string> = {};
  const createdAt = now().toISOString();
  for (const table of tables) {
    const columns = table === 'pictures' ? 'id, data, width, height, created_at' : '*';
    rows[table] = await sql.all<Row>(`SELECT ${columns} FROM ${table} ORDER BY rowid`);
    counts[table] = rows[table].length;
    hashes[table] = await digest(JSON.stringify(rows[table]));
  }
  return {
    format: formatName,
    formatVersion,
    schema: latestSchemaVersion,
    createdAt,
    counts,
    hashes,
    tables: rows,
  };
}

async function replaceAll(sql: Sql, backup: Backup): Promise<void> {
  // To-dos can point at discoveries that come later in the file.
  await sql.exec('PRAGMA defer_foreign_keys = ON');
  // A discovery can't be deleted while a to-do still points at it.
  await sql.exec(
    'UPDATE entries SET source_id = NULL, parent_id = NULL; UPDATE places SET parent_id = NULL;',
  );
  for (const table of [...tables].reverse()) await sql.exec(`DELETE FROM ${table}`);
  await sql.exec('DELETE FROM drafts');
  for (const table of tables) {
    const known = new Set(
      (await sql.all<{ name: string }>(`PRAGMA table_info(${table})`)).map(({ name }) => name),
    );
    for (const row of backup.tables[table]) {
      const columns = Object.keys(row);
      // Names go into the SQL, so only ones this journal has are allowed.
      if (columns.length === 0 || !columns.every((name) => known.has(name))) throw damaged();
      await sql.run(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        ...columns.map((name) => row[name]),
      );
    }
  }
  // Before format 7 a place was only text.
  if (backup.schema < 7) await sql.exec(placesFromText);
  if (backup.schema < 9) await sql.exec(sittingsFromPlays);
  // Before format 17 these had no playthrough. Later ones already say.
  await sql.exec(photosAndLinksToRuns);
  if ((await sql.all('PRAGMA foreign_key_check')).length > 0) throw damaged();
}

export function createBackupRepository(db: Database, tools: BackupTools) {
  return {
    /** The whole journal as text, ready to save as a file. */
    create: (): Promise<string> =>
      db.quietTransaction(async (sql) => JSON.stringify(await readAll(sql, tools))),

    /** Checks the whole file and says what restoring it would change. Changes nothing. */
    preview: async (text: string): Promise<BackupPreview> => {
      const backup = await openBackup(text, tools.digest);
      return db.read((sql) => compare(sql, backup));
    },

    /**
     * Replaces the journal with a backup, completely or not at all. Returns the
     * journal it replaced, so that can be undone. `keep` puts that somewhere safe,
     * and nothing is replaced if it can't.
     */
    async restore(text: string, keep?: (before: string) => Promise<void>): Promise<string> {
      const backup = await openBackup(text, tools.digest);
      try {
        return await db.transaction(async (sql) => {
          const before = JSON.stringify(await readAll(sql, tools));
          await replaceAll(sql, backup);
          // Last, so a restore that fails leaves the copy from an earlier one alone.
          await keep?.(before);
          return before;
        });
      } catch (error) {
        // SQLite refuses values the journal could never hold.
        if (/constraint|datatype|cannot store/i.test(String(error))) throw damaged();
        throw error;
      }
    },
  };
}

export type BackupRepository = ReturnType<typeof createBackupRepository>;
