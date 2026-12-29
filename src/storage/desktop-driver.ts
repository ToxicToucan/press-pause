/** Connects `Database` to the SQLite file on a PC. The program around the app opens it, in `desktop/app/src/journal.rs`. */

import { desktop } from '@/config/desktop';

import type { SqlDriver, SqlValue } from './database';

/** `name` is a file beside the journal, or one in the folder with the copies. */
export async function openDesktopFile(name: string, inCopies = false): Promise<SqlDriver> {
  const { ask } = desktop!;
  const id = await ask<number>('journal_open', { name, inCopies });
  return {
    exec: (sql) => ask('journal_exec', { id, sql }),
    run: (sql, params) => ask('journal_run', { id, sql, params }),
    all: <Row>(sql: string, params: SqlValue[]) => ask<Row[]>('journal_all', { id, sql, params }),
    close: () => ask('journal_close', { id }),
  };
}
