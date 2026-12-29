/** Text that is being written and isn't saved yet, so closing the app loses nothing. */

import type { Database, Sql } from './database';

/** Inside the save of what was written, so a draft can't come back after it. */
export const retireDraft = (sql: Sql, key: string) => sql.run('DELETE FROM drafts WHERE key = ?', key);

/**
 * Unfinished writing, saved as it is typed so that a closed app loses nothing.
 * A draft is not part of the journal, so saving one doesn't refresh the screens.
 */
export function createDraftRepository(db: Database, { now }: { now: () => Date }) {
  return {
    async get<T>(key: string): Promise<T | null> {
      const row = await db.read((sql) =>
        sql.first<{ body: string }>('SELECT body FROM drafts WHERE key = ?', key),
      );
      if (!row) return null;
      try {
        return JSON.parse(row.body) as T;
      } catch {
        return null;
      }
    },

    set: (key: string, value: unknown): Promise<void> =>
      db.quietTransaction((sql) =>
        sql.run(
          `INSERT INTO drafts (key, body, updated_at) VALUES (?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
          key,
          JSON.stringify(value),
          now().toISOString(),
        ),
      ),

    clear: (key: string): Promise<void> => db.quietTransaction((sql) => retireDraft(sql, key)),
  };
}

export type DraftRepository = ReturnType<typeof createDraftRepository>;
