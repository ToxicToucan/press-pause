/** What a PC and the browser preview use in place of expo-driver.ts. The bundler picks it because of `.web` in its name. */

import { openDatabaseAsync } from 'expo-sqlite';

import { isDesktop } from '@/config/desktop';

import type { SqlDriver } from './database';
import { openDesktopFile } from './desktop-driver';

/** The same name as on the phone. Changing it would start an empty journal. */
export const journalFile = 'journal.db';

/** The same for the browser, and for the PC app, which keeps the journal in a file of its own. */
export async function openExpoDriver(): Promise<SqlDriver> {
  if (isDesktop) return openDesktopFile(journalFile);
  const db = await openDatabaseAsync(journalFile);
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params) => {
      await db.runAsync(sql, params);
    },
    all: (sql, params) => db.getAllAsync(sql, params),
    close: () => db.closeAsync(),
  };
}
