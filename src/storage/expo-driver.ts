/**
 * Connects `Database` to the SQLite of the phone. The tests connect it to the one in Node instead,
 * so they run the same SQL.
 */

import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { SqlDriver } from './database';

/** Changing this name would start an empty journal. It is not the app's display name. */
export const journalFile = 'journal.db';

export const openExpoDriver = async () => driverFor(await openDatabaseAsync(journalFile));

/** Another file, which nothing else has open. */
export const openFile = async (name: string, folder: string) =>
  driverFor(await openDatabaseAsync(name, { useNewConnection: true }, folder));

/**
 * Puts Expo's database behind the small interface in `sql.ts`, so nothing else in the app knows Expo is
 * there.
 */
function driverFor(db: SQLiteDatabase): SqlDriver {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => {
      await db.runAsync(sql, params);
    },
    all: <Row>(sql: string, params: (string | number | null)[]) => db.getAllAsync<Row>(sql, params),
    close: () => db.closeAsync(),
  };
}
