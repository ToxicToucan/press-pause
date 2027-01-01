/** Notes written before saying which game they belong to. They wait on the Notes page. */

import { ValidationError } from '@/domain/basics/errors';
import { parseEntryText, type EntryDetails } from '@/domain/journal/entry';
import type { EntryKind } from '@/domain/journal/entry-kinds';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';

/** Something written down before saying which game it belongs to. */
export type Thought = { id: string; text: string; createdAt: string };

const waiting = 'deleted_at IS NULL AND entry_id IS NULL';

/** Everything the app can do with notes that have no game yet. */
export function createInboxRepository(db: Database, { now, newId }: RecordTools, entries: EntryRepository) {
  const change = (sql: Sql, id: string, column: 'deleted_at' | 'entry_id' | 'text', value: string | null) =>
    sql.run(
      `UPDATE thoughts SET ${column} = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
      value,
      now().toISOString(),
      id,
    );

  const insert = async (sql: Sql, typed: string): Promise<string> => {
    const text = parseEntryText(typed);
    const id = newId();
    const at = now().toISOString();
    await sql.run(
      'INSERT INTO thoughts (id, text, created_at, updated_at) VALUES (?, ?, ?, ?)',
      id,
      text,
      at,
      at,
    );
    return id;
  };

  return {
    /** Newest first. */
    list: (): Promise<Thought[]> =>
      db.read((sql) =>
        sql.all<Thought>(
          `SELECT id, text, created_at AS createdAt FROM thoughts WHERE ${waiting} ORDER BY created_at DESC, id`,
        ),
      ),

    addIn: insert,
    /** `draft` is what it was written in, which is used up in the same save. */
    add: (typed: string, draft?: string): Promise<string> =>
      db.transaction(async (sql) => {
        if (draft) await retireDraft(sql, draft);
        return insert(sql, typed);
      }),

    edit: async (id: string, typed: string): Promise<void> => {
      const text = parseEntryText(typed);
      await db.transaction((sql) => change(sql, id, 'text', text));
    },

    /** Makes an entry of it, word for word. It can only be moved once. Returns the entry's id. */
    move: (
      id: string,
      gameId: string,
      filing: Pick<EntryDetails, 'discoveryType' | 'tabId'> & { kind: EntryKind },
    ): Promise<string> =>
      db.transaction(async (sql) => {
        const thought = await sql.first<{ text: string }>(
          `SELECT text FROM thoughts WHERE id = ? AND ${waiting}`,
          id,
        );
        if (!thought)
          throw new ValidationError(
            'This note is no longer here. It may be in a game already, or in Deleted.',
          );
        const entry = await entries.addIn(sql, { ...filing, gameId, text: thought.text });
        await change(sql, id, 'entry_id', entry.id);
        return entry.id;
      }),

    /** Takes the entry away again and puts the thought back. */
    undoMove: (id: string, entryId: string): Promise<void> =>
      db.transaction(async (sql) => {
        await entries.removeIn(sql, entryId);
        await change(sql, id, 'entry_id', null);
      }),

    remove: (id: string) => db.transaction((sql) => change(sql, id, 'deleted_at', now().toISOString())),
    restore: (id: string) => db.transaction((sql) => change(sql, id, 'deleted_at', null)),
  };
}

export type InboxRepository = ReturnType<typeof createInboxRepository>;
