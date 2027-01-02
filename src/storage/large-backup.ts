/**
 * The file for a journal with more pictures than fit in one text. It is an SQLite file with the same
 * backup text in it, and each picture beside it in a row of its own, so they are never all in memory. PDFs
 * go in the same way, in pieces.
 */

import { Database, type Sql, type SqlDriver, type SqlValue } from './database';
import type { Row } from './backup-check';

/** A large backup on this device. Opening it makes the file when it isn't there yet. */
export type LargeFile = { open: () => Promise<SqlDriver> };

/** How every SQLite file begins. A backup that is one text begins with a bracket. */
export const startsLikeLarge = (start: Uint8Array) =>
  String.fromCharCode(...start.subarray(0, 15)) === 'SQLite format 3';

/** Puts a picture in the file, and gives what stands for it in the text. */
export type PutPicture = (id: SqlValue, data: SqlValue) => Promise<void>;
/** Puts a piece of a PDF in the file. */
export type PutPiece = (name: string, piece: Uint8Array) => Promise<void>;
/** What a picture row of the backup holds, checked to the last dot. */
export type PictureData = (row: Row) => Promise<SqlValue>;

/** Fills a new file. `write` puts the pictures in and gives the text. All of it is saved, or nothing. */
export async function writeLarge(
  file: LargeFile,
  write: (put: PutPicture, putPiece: PutPiece) => Promise<string>,
): Promise<void> {
  const db = new Database(await file.open());
  try {
    // One file and nothing beside it, because only that one is shared.
    await db.configure('PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL;');
    await db.quietTransaction(async (sql) => {
      await sql.exec(`
        CREATE TABLE backup (body TEXT NOT NULL);
        CREATE TABLE pictures (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
      `);
      const put = (id: SqlValue, data: SqlValue | Uint8Array) =>
        sql.run('INSERT INTO pictures (id, data) VALUES (?, ?)', id, data);
      const body = await write(put, put);
      await sql.run('INSERT INTO backup (body) VALUES (?)', body);
    });
  } finally {
    await db.close();
  }
}

/** The file comes from outside, so it may hold these two tables and nothing that could run by itself. */
async function hasOnlyOurs(sql: Sql): Promise<boolean> {
  const parts = await sql.all<{ type: string; name: string }>(
    "SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_autoindex_%' ORDER BY name",
  );
  return parts.map(({ type, name }) => `${type} ${name}`).join() === 'table backup,table pictures';
}

/** What SQLite says about a file that was cut short, changed, or never was one. */
const brokenFile = /malformed|not a database|no such|corrupt|disk I\/O/i;

/**
 * Opens a large backup for as long as `work` takes. `damaged` makes the error for a file that isn't whole.
 * The file is only read.
 */
export async function readLarge<T>(
  file: LargeFile,
  damaged: () => Error,
  work: (
    body: string,
    pictures: {
      /** Of the pictures and the pieces of PDFs together. */
      count: number;
      find: (id: SqlValue) => Promise<string>;
      findPiece: (name: string) => Promise<Uint8Array>;
    },
  ) => Promise<T>,
): Promise<T> {
  const db = new Database(await file.open());
  /** Only what is asked of this file can mean that it is broken. Trouble with the journal is something else. */
  const ask = <R>(question: (sql: Sql) => Promise<R>): Promise<R> =>
    db.read(question).catch((error) => {
      throw brokenFile.test(String(error)) ? damaged() : error;
    });
  try {
    await ask((sql) => sql.exec('PRAGMA trusted_schema = OFF; PRAGMA query_only = ON;'));
    if (!(await ask(hasOnlyOurs))) throw damaged();
    const found = await ask((sql) => sql.all<{ body: SqlValue }>('SELECT body FROM backup LIMIT 2'));
    if (found.length !== 1 || typeof found[0].body !== 'string') throw damaged();
    const counted = await ask((sql) => sql.first<{ rows: number }>('SELECT count(*) AS rows FROM pictures'));
    const dataOf = async (id: SqlValue) =>
      (await ask((sql) => sql.first<{ data: unknown }>('SELECT data FROM pictures WHERE id = ?', id)))?.data;
    return await work(found[0].body, {
      count: counted?.rows ?? 0,
      find: async (id) => {
        const data = await dataOf(id);
        if (typeof data !== 'string') throw damaged();
        return data;
      },
      findPiece: async (name) => {
        const data = await dataOf(name);
        if (!(data instanceof Uint8Array)) throw damaged();
        return data;
      },
    });
  } finally {
    await db.close();
  }
}
