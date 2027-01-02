/**
 * The five copies of the journal the app keeps on the phone by itself. Photos never change once
 * saved, so they are stored once for all copies.
 */

import { createBackupRepository, mostPictures, type BackupRepository, type BackupSource } from './backup';
import type { PdfFiles } from './backup-pdfs';
import { Database, type Sql, type SqlDriver } from './database';
import type { RecordTools } from './record-tools';
import { migrate } from './migrations';

/** The newest ones stay. */
export const copiesKept = 5;

const indexFile = 'index.db';
/** A copy as a large backup, while the player looks at it. */
const largeFile = 'reading-large.db';
/** Small enough that other work gets its turn in between. */
const picturesAtOnce = 10;
/** What changes here isn't worth a copy of its own. */
/** How far this device is with the others. A copy is only the journal, and never has the code in it. */
const notCopied = ['sync_rows', 'sync_state'];
const unwatched = ['drafts', 'settings', 'kept_files', ...notCopied];

export type CopyReason = 'day' | 'update' | 'asked' | 'sync';
export type JournalCopy = { id: number; madeAt: string; reason: CopyReason; games: number; entries: number };

/** Files next to each other in a folder only the app sees. */
type CopyFiles = {
  /** Where the journal itself is. */
  journal: string;
  /** Where a file in the folder is. */
  path: (name: string) => string;
  open: (name: string) => Promise<SqlDriver>;
  /** Fine when it isn't there. */
  remove: (name: string) => void | Promise<void>;
};

type Tools = Pick<RecordTools, 'now' | 'digest'>;

// Photos never change once saved, so all copies share one set. Five copies then take about as much
// room as the photos once, and a new copy only has to write the new ones.
const indexTables = `
  PRAGMA secure_delete = ON;
  CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS copies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    made_at TEXT NOT NULL,
    reason TEXT NOT NULL,
    signature TEXT NOT NULL,
    games INTEGER NOT NULL,
    entries INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS copy_pictures (
    copy_id INTEGER NOT NULL,
    picture_id TEXT NOT NULL,
    PRIMARY KEY (copy_id, picture_id)
  );
`;

const fileOf = (id: number) => `copy-${id}.db`;
const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;
const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

type Part = { type: string; name: string; sql: string };

const partsOf = (sql: Sql) =>
  sql.all<Part>(
    `SELECT type, name, sql FROM live.sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'`,
  );

/** Changes when something is added, changed or erased. Reads no words. */
async function signatureOf(sql: Sql, digest: Tools['digest']): Promise<string> {
  const found: string[] = [];
  for (const { type, name } of await partsOf(sql)) {
    if (type !== 'table' || unwatched.includes(name)) continue;
    const columns = await sql.all<{ name: string }>(`PRAGMA live.table_info(${quoted(name)})`);
    const has = (column: string) => columns.some((one) => one.name === column);
    // Another order doesn't count as a change of the thing itself.
    const order = ['position', 'queue_position'].filter(has);
    const places = order.map((column) => `total(${column} * rowid)`).join(` || ',' || `) || "''";
    const newest = has('updated_at') ? 'max(updated_at)' : 'NULL';
    const row = await sql.first<{ rows: number; newest: string | null; places: string }>(
      `SELECT count(*) AS rows, ${newest} AS newest, ${places} AS places FROM live.${quoted(name)}`,
    );
    let mark = `${row?.newest ?? ''}`;
    if (!has('updated_at') && name !== 'pictures') {
      // Mostly what belongs to what, such as a game in a collection. One out and one in is the same number.
      mark = await digest(JSON.stringify(await sql.all(`SELECT * FROM live.${quoted(name)} ORDER BY rowid`)));
    }
    found.push(`${name}:${row?.rows}:${mark}:${row?.places}`);
  }
  return found.sort().join('|');
}

/** Without what was deleted. The first formats had no entries. */
async function countOf(sql: Sql, table: 'games' | 'entries'): Promise<number> {
  const columns = await sql.all<{ name: string }>(`PRAGMA live.table_info(${table})`);
  if (columns.length === 0) return 0;
  const where = columns.some(({ name }) => name === 'deleted_at') ? 'WHERE deleted_at IS NULL' : '';
  return (
    (await sql.first<{ rows: number }>(`SELECT count(*) AS rows FROM live.${table} ${where}`))?.rows ?? 0
  );
}

/**
 * Copies of the whole journal that the app makes by itself and keeps on the phone. They copy the
 * tables as they are, whatever their format, so one can be made before an update changes them.
 */
export function createCopyKeeper(files: CopyFiles, tools: Tools, most = mostPictures) {
  // One thing at a time, or two copies could be made for one day.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  };

  async function withIndex<T>(work: (sql: Sql, db: Database) => Promise<T>): Promise<T> {
    const db = new Database(await files.open(indexFile));
    try {
      await db.configure(indexTables);
      return await db.read((sql) => work(sql, db));
    } finally {
      await db.close();
    }
  }

  const list = () =>
    withIndex((sql) =>
      sql.all<JournalCopy>(
        'SELECT id, made_at AS madeAt, reason, games, entries FROM copies ORDER BY id DESC',
      ),
    );

  /** Takes copies out of the index first, so a file that stays behind is never offered. */
  async function drop(ids: number[]) {
    await withIndex(async (sql) => {
      await sql.exec('BEGIN IMMEDIATE');
      for (const id of ids) {
        await sql.run('DELETE FROM copies WHERE id = ?', id);
        await sql.run('DELETE FROM copy_pictures WHERE copy_id = ?', id);
      }
      await sql.exec('DELETE FROM pictures WHERE id NOT IN (SELECT picture_id FROM copy_pictures)');
      const gone = await sql.first<{ rows: number }>('SELECT changes() AS rows');
      await sql.exec('COMMIT');
      // Gives the room of the photos back to the phone.
      if (gone?.rows) await sql.exec('VACUUM');
    });
    for (const id of ids) await files.remove(fileOf(id));
  }

  /** The number of the next copy, or null when nothing has changed since the last one. */
  async function prepare(always: boolean) {
    return withIndex(async (sql) => {
      await sql.run('ATTACH DATABASE ? AS live', files.journal);
      const signature = await signatureOf(sql, tools.digest);
      const last = await sql.first<{ id: number; signature: string }>(
        'SELECT id, signature FROM copies ORDER BY id DESC LIMIT 1',
      );
      const games = await sql.first<{ rows: number }>('SELECT count(*) AS rows FROM live.games');
      if (!always && (last?.signature === signature || (!last && !games?.rows))) return null;
      const hasPictures = (await partsOf(sql)).some(({ name }) => name === 'pictures');
      let left = hasPictures;
      while (left) {
        const missing = await sql.all<{ id: string }>(
          `SELECT id FROM live.pictures WHERE id NOT IN (SELECT id FROM main.pictures) LIMIT ${picturesAtOnce}`,
        );
        if (missing.length === 0) left = false;
        else {
          await sql.run(
            `INSERT OR IGNORE INTO main.pictures (id, data)
             SELECT id, data FROM live.pictures WHERE id IN (${missing.map(() => '?').join(', ')})`,
            ...missing.map(({ id }) => id),
          );
        }
      }
      const next = await sql.first<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'copies'");
      // The same journal again replaces the last copy, or a few of those would push out all the older ones.
      const twin = last?.signature === signature ? last.id : null;
      return { id: (next?.seq ?? 0) + 1, signature, twin };
    });
  }

  /** Makes a copy, if anything changed since the last one. */
  async function make(reason: CopyReason): Promise<boolean> {
    const next = await prepare(reason !== 'day');
    if (!next) return false;
    const { id, signature, twin } = next;
    // Left by a try that didn't finish.
    await files.remove(fileOf(id));
    const driver = await files.open(fileOf(id));
    try {
      const db = new Database(driver);
      await db.configure('PRAGMA foreign_keys = OFF');
      await db.read(async (sql) => {
        await sql.run('ATTACH DATABASE ? AS live', files.journal);
        await sql.run('ATTACH DATABASE ? AS kept', files.path(indexFile));
      });
      await db.read(async (sql) => {
        // Not an immediate one, which would lock the journal as well and make a save wait or fail.
        await sql.exec('BEGIN');
        const parts = await partsOf(sql);
        for (const { type, sql: create } of parts) if (type === 'table') await sql.exec(create);
        for (const { type, name } of parts) {
          if (type !== 'table' || notCopied.includes(name)) continue;
          if (name !== 'pictures') {
            await sql.exec(
              `INSERT INTO main.${quoted(name)} SELECT * FROM live.${quoted(name)} ORDER BY rowid`,
            );
            continue;
          }
          const columns = (await sql.all<{ name: string }>('PRAGMA live.table_info(pictures)')).map(
            (column) => column.name,
          );
          await sql.exec(
            `INSERT INTO main.pictures (${columns.join(', ')})
             SELECT ${columns
               .map((column) =>
                 // Small ones are drawn again when they are needed.
                 column === 'data' ? "''" : column === 'small' ? 'NULL' : column,
               )
               .join(', ')}
             FROM live.pictures ORDER BY rowid`,
          );
          // One added since the others were gathered.
          await sql.exec('INSERT OR IGNORE INTO kept.pictures (id, data) SELECT id, data FROM live.pictures');
          await sql.run('INSERT INTO kept.copy_pictures SELECT ?, id FROM live.pictures', id);
        }
        for (const { type, sql: create } of parts) if (type !== 'table') await sql.exec(create);
        const version = await sql.first<{ user_version: number }>('PRAGMA live.user_version');
        await sql.exec(`PRAGMA main.user_version = ${Number(version?.user_version)}`);
        await sql.run(
          `INSERT INTO kept.copies (id, made_at, reason, signature, games, entries) VALUES (?, ?, ?, ?, ?, ?)`,
          id,
          tools.now().toISOString(),
          reason,
          signature,
          await countOf(sql, 'games'),
          await countOf(sql, 'entries'),
        );
        await sql.exec('COMMIT');
      });
      await db.close();
    } catch (error) {
      await driver.close().catch(() => undefined);
      await files.remove(fileOf(id));
      throw error;
    }
    const others = (await list()).filter((copy) => copy.id !== twin);
    const old = [...(twin === null ? [] : [twin]), ...others.slice(copiesKept).map((copy) => copy.id)];
    if (old.length > 0) await drop(old);
    return true;
  }

  /** Opens a copy of the copy, brought up to today's format, for as long as `work` takes. */
  async function asBackup<T>(
    { id, madeAt }: Pick<JournalCopy, 'id' | 'madeAt'>,
    work: (backup: BackupRepository) => Promise<T>,
    pdfs: PdfFiles | null = null,
    mostInOneText = most,
  ): Promise<T> {
    const working = 'reading.db';
    await files.remove(working);
    const source = await files.open(fileOf(id));
    try {
      await source.run('VACUUM INTO ?', [files.path(working)]);
    } finally {
      await source.close();
    }
    const db = new Database(await files.open(working));
    try {
      await db.read(async (sql) => {
        await sql.run('ATTACH DATABASE ? AS kept', files.path(indexFile));
        if (await sql.first("SELECT 1 FROM main.sqlite_master WHERE name = 'pictures'")) {
          await sql.exec(
            `UPDATE main.pictures SET data =
               coalesce((SELECT data FROM kept.pictures WHERE pictures.id = main.pictures.id), '')`,
          );
        }
        await sql.exec('DETACH DATABASE kept');
      });
      await migrate(db);
      const tool = { digest: tools.digest, now: () => new Date(madeAt) };
      return await work(createBackupRepository(db, tool, mostInOneText, pdfs));
    } finally {
      await db.close();
      await files.remove(working);
    }
  }

  return {
    list: () => inTurn(list),
    make: (reason: CopyReason) => inTurn(() => make(reason)),
    /** One a day, and only when something changed since the last one. */
    makeIfDue: () =>
      inTurn(async () => {
        const [last] = await list();
        if (last && dayOf(new Date(last.madeAt)) === dayOf(tools.now())) return false;
        return make('day');
      }),
    /**
     * The copy as a backup, brought up to today's format. The copy itself stays as it is. A large one is a
     * file that stays until the next one is read.
     */
    read: (copy: Pick<JournalCopy, 'id' | 'madeAt'>): Promise<BackupSource> =>
      inTurn(async () => {
        await files.remove(largeFile);
        return asBackup(copy, async (backup) => {
          if (!(await backup.isLarge())) return backup.create();
          const large = { open: () => files.open(largeFile) };
          await backup.createLarge(large);
          return large;
        });
      }),
    /**
     * Gives the copy to `write` as a backup to make a file of, such as one in a folder outside the app. The
     * journal itself isn't held up by it, however long that takes.
     */
    send: <T>(
      copy: Pick<JournalCopy, 'id' | 'madeAt'>,
      write: (backup: BackupRepository) => Promise<T>,
      pdfs: PdfFiles | null = null,
      mostInOneText = most,
    ): Promise<T> => inTurn(() => asBackup(copy, write, pdfs, mostInOneText)),
    clear: () =>
      inTurn(async () => {
        await files.remove(largeFile);
        await drop((await list()).map(({ id }) => id));
      }),
  };
}

export type CopyKeeper = ReturnType<typeof createCopyKeeper>;
