import { NewerJournalError, ValidationError } from '@/domain/errors';

import type { Database, Sql, SqlValue } from './database';
import { latestSchemaVersion, placesFromText } from './migrations';

/** Never the app's name, which can still change. */
const formatName = 'game-journal-backup';
const formatVersion = 1;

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
  'entries',
  'entry_people',
  'reminders',
  'thoughts',
  'photos',
  'sessions',
  'plays',
  'links',
  'hidden_parts',
  'settings',
] as const;
type Table = (typeof tables)[number];
type Row = Record<string, SqlValue>;

export type Backup = {
  format: typeof formatName;
  formatVersion: number;
  /** The journal format the rows came from. */
  schema: number;
  createdAt: string;
  counts: Record<string, number>;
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
  const { formatVersion: version, schema, createdAt, counts, tables: found } = file;
  if (typeof version !== 'number' || typeof schema !== 'number') throw damaged();
  if (version > formatVersion || schema > latestSchemaVersion) {
    throw new NewerJournalError('This backup was made by a newer version of the app. Update the app first.');
  }
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) throw damaged();
  if (!isRecord(counts) || !isRecord(found)) throw damaged();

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
    tables: checked,
  };
}

const visible = (rows: Row[]) =>
  rows.filter((row) => row.deleted_at === null || row.deleted_at === undefined);

export const summarize = ({ createdAt, tables: rows }: Backup): BackupSummary => ({
  createdAt,
  games: visible(rows.games).length,
  entries: visible(rows.entries).length,
  sessions: visible(rows.sessions).length,
});

/** Everything as of one moment. Includes deleted records, which can still be brought back. */
async function readAll(sql: Sql, createdAt: string): Promise<Backup> {
  const rows = {} as Record<Table, Row[]>;
  const counts: Record<string, number> = {};
  for (const table of tables) {
    rows[table] = await sql.all<Row>(`SELECT * FROM ${table} ORDER BY rowid`);
    counts[table] = rows[table].length;
  }
  return { format: formatName, formatVersion, schema: latestSchemaVersion, createdAt, counts, tables: rows };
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
  if ((await sql.all('PRAGMA foreign_key_check')).length > 0) throw damaged();
}

export function createBackupRepository(db: Database, { now }: { now: () => Date }) {
  return {
    /** The whole journal as text, ready to save as a file. */
    create: (): Promise<string> =>
      db.quietTransaction(async (sql) => JSON.stringify(await readAll(sql, now().toISOString()))),

    /**
     * Replaces the journal with a backup, completely or not at all. Returns the
     * journal it replaced, so that can be undone.
     */
    async restore(text: string): Promise<string> {
      const backup = parseBackup(text);
      try {
        return await db.transaction(async (sql) => {
          const before = await readAll(sql, now().toISOString());
          await replaceAll(sql, backup);
          return JSON.stringify(before);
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
