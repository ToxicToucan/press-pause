import { DatabaseSync } from 'node:sqlite';

import type { SqlDriver, SqlValue } from '@/storage/database';

/** Real SQLite on a real file, so tests cover actual constraints and restarts. */
export function openNodeDriver(path: string): SqlDriver {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  return {
    exec: async (sql) => db.exec(sql),
    run: async (sql, params) => {
      db.prepare(sql).run(...params);
    },
    all: async <Row>(sql: string, params: SqlValue[]) => db.prepare(sql).all(...params) as Row[],
    close: async () => db.close(),
  };
}
