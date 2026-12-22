import { openDatabaseAsync } from 'expo-sqlite';

import type { SqlDriver } from './database';

/** Changing this name would start an empty journal. It is not the app's display name. */
const journalFile = 'journal.db';

export async function openExpoDriver(): Promise<SqlDriver> {
  const db = await openDatabaseAsync(journalFile);
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => {
      await db.runAsync(sql, params);
    },
    all: <Row>(sql: string, params: (string | number | null)[]) => db.getAllAsync<Row>(sql, params),
    close: () => db.closeAsync(),
  };
}
