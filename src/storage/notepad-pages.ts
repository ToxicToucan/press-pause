/**
 * The pages of Notepad mode. They aren't stored anywhere of their own: a page is a column of a
 * note, a character, a place or a game. Each letter is saved, and screens hear of it once the
 * player stops.
 */

import { parseEntryText } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';
import type { Filing } from '@/domain/journal/note-categories';
import type { PageKind, PageRef } from '@/domain/writing/notepad';

import type { Database } from './database';
import { retireDraft } from './drafts';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';
import type { InboxRepository } from './inbox';
import { shownPart } from './scripts';
import { followRename } from './text-links';

/** The one column that each kind of page writes in. */
export const columns = {
  entry: { table: 'entries', column: 'text', id: 'id' },
  person: { table: 'people', column: 'notes', id: 'id' },
  place: { table: 'places', column: 'notes', id: 'id' },
  notes: { table: 'library_entries', column: 'notes', id: 'game_id' },
  thought: { table: 'thoughts', column: 'text', id: 'id' },
  script: { table: 'script_parts', column: 'text', id: 'id' },
} as const satisfies Record<Exclude<PageKind, 'map'>, { table: string; column: string; id: string }>;

export type WrittenPage = PageRef & { kind: keyof typeof columns };

/** Pages of Notepad mode. They are the same rows as everywhere else, written a letter at a time. */
export function createPageRepository(
  db: Database,
  { now }: RecordTools,
  { entries, inbox }: { entries: EntryRepository; inbox: InboxRepository },
) {
  return {
    /** A new note, whose `draft` is used up in the same save. Without a game it waits in Quick add. */
    create: ({
      gameId,
      text,
      draft,
      ...filing
    }: Filing & { gameId: string | null; text: string; draft: string }): Promise<PageRef> =>
      db.transaction(async (sql) => {
        await retireDraft(sql, draft);
        if (gameId === null) return { kind: 'thought', id: await inbox.addIn(sql, text) };
        const { id } = await entries.addIn(sql, { ...filing, gameId, text });
        return { kind: 'entry', id };
      }),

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
             UNION ALL SELECT game_id FROM script_parts WHERE ${shownPart}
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
