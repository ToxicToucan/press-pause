import { parseEntryText } from '@/domain/entry';
import { titleOf } from '@/domain/markdown';
import type { PageKind, PageRef } from '@/domain/notepad';

import type { Database } from './database';
import type { RecordTools } from './games';
import { followRename } from './text-links';

/** The one column that each kind of page writes in. */
const columns = {
  entry: { table: 'entries', column: 'text', id: 'id' },
  person: { table: 'people', column: 'notes', id: 'id' },
  place: { table: 'places', column: 'notes', id: 'id' },
  notes: { table: 'library_entries', column: 'notes', id: 'game_id' },
  thought: { table: 'thoughts', column: 'text', id: 'id' },
} as const satisfies Record<Exclude<PageKind, 'map'>, { table: string; column: string; id: string }>;

export type WrittenPage = PageRef & { kind: keyof typeof columns };

/** Pages of Notepad mode. They are the same rows as everywhere else, written a letter at a time. */
export function createPageRepository(db: Database, { now }: RecordTools) {
  return {
    /** How many pages each game has, for the folders that are shut. */
    count: (): Promise<Record<string, number>> =>
      db.read(async (sql) => {
        const from = (table: string, more = '') => `
          SELECT ${table}.game_id FROM ${table}
          JOIN playthroughs ON playthroughs.id = ${table}.playthrough_id AND playthroughs.is_current = 1
          WHERE ${table}.deleted_at IS NULL${more}`;
        const rows = await sql.all<{ game_id: string; pages: number }>(
          `SELECT game_id, count(*) AS pages FROM (
             ${from('entries', ' AND entries.parent_id IS NULL')}
             UNION ALL ${from('people')} UNION ALL ${from('places')} UNION ALL ${from('maps')}
             UNION ALL SELECT game_id FROM library_entries WHERE notes IS NOT NULL
           ) GROUP BY game_id`,
        );
        return Object.fromEntries(rows.map(({ game_id: id, pages }) => [id, pages]));
      }),

    /**
     * Called for every letter, so no screen hears of it until `settle`. A note can't be empty. While it is,
     * the words from before stay.
     */
    write: async ({ kind, id }: WrittenPage, text: string): Promise<void> => {
      const { table, column, id: key } = columns[kind];
      const isNote = kind === 'entry' || kind === 'thought';
      if (isNote && !text.trim()) return;
      if (isNote) parseEntryText(text);
      await db.quietTransaction((sql) =>
        sql.run(
          `UPDATE ${table} SET ${column} = ?, updated_at = ?, version = version + 1 WHERE ${key} = ?`,
          text.trim() ? text : null,
          now().toISOString(),
          id,
        ),
      );
    },

    /**
     * After writing: the other screens hear of it, and links follow a note whose name is no longer `title`.
     */
    settle: ({ kind, id }: WrittenPage, title: string | null): Promise<void> =>
      db.transaction(async (sql) => {
        if (kind !== 'entry' || !title) return;
        const row = await sql.first<{ game_id: string; text: string }>(
          'SELECT game_id, text FROM entries WHERE id = ? AND deleted_at IS NULL',
          id,
        );
        if (row) await followRename(sql, row.game_id, title, titleOf(row.text), now().toISOString());
      }),
  };
}

export type PageRepository = ReturnType<typeof createPageRepository>;
