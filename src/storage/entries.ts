import {
  blankEntry,
  discoveryTypes,
  parseEntryDetails,
  type DiscoveryType,
  type Entry,
  type EntryDetails,
  type EntryKind,
} from '@/domain/entry';

import type { Database, Sql } from './database';
import { ensurePlaythrough, type RecordTools } from './games';

type EntryRow = {
  id: string;
  game_id: string;
  kind: string;
  text: string;
  original_text: string;
  details: string | null;
  place: string | null;
  discovery_type: string | null;
  needs_return: number;
  pinned: number;
  source_id: string | null;
  done_at: string | null;
  created_at: string;
  updated_at: string;
};

const toEntry = (row: EntryRow): Entry => ({
  id: row.id,
  gameId: row.game_id,
  kind: row.kind === 'todo' || row.kind === 'discovery' ? row.kind : 'note',
  text: row.text,
  originalText: row.original_text,
  details: row.details,
  place: row.place,
  discoveryType:
    row.discovery_type && row.discovery_type in discoveryTypes ? (row.discovery_type as DiscoveryType) : null,
  needsReturn: row.needs_return === 1,
  pinned: row.pinned === 1,
  sourceId: row.source_id,
  doneAt: row.done_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type NewEntry = Partial<EntryDetails> & {
  gameId: string;
  kind: EntryKind;
  text: string;
  sourceId?: string;
};

/** Only the current playthrough, so a replay never shows what an earlier one found. */
const selectEntries = `
  SELECT entries.* FROM entries
  JOIN games ON games.id = entries.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = entries.playthrough_id AND playthroughs.is_current = 1
  WHERE entries.deleted_at IS NULL`;

export function createEntryRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const mustRead = async (sql: Sql, id: string): Promise<Entry> => {
    const row = await sql.first<EntryRow>(`${selectEntries} AND entries.id = ?`, id);
    if (!row) throw new Error('This entry is no longer in the journal.');
    return toEntry(row);
  };

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    list: (gameId: string): Promise<Entry[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<EntryRow>(
          `${selectEntries} AND entries.game_id = ? ORDER BY entries.created_at DESC, entries.id`,
          gameId,
        );
        return rows.map(toEntry);
      }),

    find: (id: string): Promise<Entry | null> =>
      db.read(async (sql) => {
        const row = await sql.first<EntryRow>(`${selectEntries} AND entries.id = ?`, id);
        return row && toEntry(row);
      }),

    /** The first entry of a game also starts its playthrough. Both save together. */
    add(input: NewEntry): Promise<Entry> {
      return db.transaction(async (sql) => {
        const details = parseEntryDetails({ ...blankEntry, ...input });
        const playthrough = await ensurePlaythrough(sql, input.gameId, tools);
        if (input.sourceId && (await mustRead(sql, input.sourceId)).gameId !== input.gameId) {
          throw new Error('A to-do can only come from the same game.');
        }
        const at = now().toISOString();
        const id = newId();
        await sql.run(
          `INSERT INTO entries
             (id, game_id, playthrough_id, kind, text, original_text, details, place, discovery_type,
              needs_return, pinned, source_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.gameId,
          playthrough.id,
          input.kind,
          details.text,
          details.text,
          details.details,
          details.place,
          details.discoveryType,
          Number(details.needsReturn),
          Number(details.pinned),
          input.sourceId ?? null,
          at,
          at,
        );
        return mustRead(sql, id);
      });
    },

    edit(id: string, input: EntryDetails): Promise<Entry> {
      return db.transaction(async (sql) => {
        const next = parseEntryDetails(input);
        await mustRead(sql, id);
        await sql.run(
          `UPDATE entries SET text = ?, details = ?, place = ?, discovery_type = ?, needs_return = ?,
             pinned = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          next.text,
          next.details,
          next.place,
          next.discoveryType,
          Number(next.needsReturn),
          Number(next.pinned),
          now().toISOString(),
          id,
        );
        return mustRead(sql, id);
      });
    },

    setDone: (id: string, done: boolean): Promise<Entry> =>
      db.transaction(async (sql) => {
        await mustRead(sql, id);
        const at = now().toISOString();
        await sql.run(
          'UPDATE entries SET done_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          done ? at : null,
          at,
          id,
        );
        return mustRead(sql, id);
      }),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type EntryRepository = ReturnType<typeof createEntryRepository>;
