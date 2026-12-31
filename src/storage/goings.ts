/**
 * Where the player was going next in a game, when it was said without ending a session. Also what
 * they said an item is not for.
 */

import { ValidationError } from '@/domain/basics/errors';
import { parseGoing, type GoingDetails, type SavedGoing } from '@/domain/sessions/going';
import type { NotHere, TrySpot } from '@/domain/journal/try-here';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';

type GoingRow = {
  id: string;
  text: string | null;
  entry_id: string | null;
  created_at: string;
};
type NotHereRow = {
  id: string;
  item_id: string;
  entry_id: string | null;
  map_id: string | null;
  door: string | null;
};

/** Only the current playthrough's. */
const inPlay = (table: string) => `
  JOIN games ON games.id = ${table}.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = ${table}.playthrough_id AND playthroughs.is_current = 1
  WHERE ${table}.deleted_at IS NULL AND ${table}.game_id = ?`;

/** Going to something of another game or playthrough would show it here. `record` is a session or a playthrough. */
export async function checkIsTodo(sql: Sql, record: string, todo: string): Promise<void> {
  const found = await sql.first(
    `SELECT 1 FROM entries WHERE id = ?1 AND kind = 'todo' AND deleted_at IS NULL AND playthrough_id IN (
       SELECT playthrough_id FROM sessions WHERE id = ?2 UNION SELECT id FROM playthroughs WHERE id = ?2
     )`,
    todo,
    record,
  );
  if (!found) throw new ValidationError('That to-do is no longer here. Pick another one.');
}

/** Where the player is going next, and what they said an item is not for. */
export function createGoingRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const takeBack = (table: 'goings' | 'not_here', id: string): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        `UPDATE ${table} SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
        at,
        at,
        id,
      );
    });

  return {
    /** Newest first. What was said as a session ended is in that session instead. */
    list: (gameId: string): Promise<SavedGoing[]> =>
      db.read(async (sql) =>
        (
          await sql.all<GoingRow>(
            `SELECT goings.id, goings.text, goings.entry_id, goings.created_at FROM goings ${inPlay('goings')}
               AND goings.session_id IS NULL
             ORDER BY goings.created_at DESC, goings.rowid DESC`,
            gameId,
          )
        ).map((row) => ({
          id: row.id,
          text: row.text,
          todoId: row.entry_id,
          createdAt: row.created_at,
        })),
      ),

    /**
     * Replaces where they were going. The former one stays below it, so `takeBack` brings that back.
     * `draft` goes in the same save.
     */
    set: (gameId: string, input: GoingDetails, draft?: string): Promise<string> =>
      db.transaction(async (sql) => {
        if (draft) await retireDraft(sql, draft);
        const { text, todoId } = parseGoing(input);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        if (todoId) await checkIsTodo(sql, playthrough.id, todoId);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO goings (id, game_id, playthrough_id, text, entry_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          text,
          todoId,
          at,
          at,
        );
        return id;
      }),

    takeBack: (id: string) => takeBack('goings', id),

    notHere: (gameId: string): Promise<NotHere[]> =>
      db.read(async (sql) =>
        (
          await sql.all<NotHereRow>(
            `SELECT not_here.id, item_id, entry_id, map_id, door FROM not_here ${inPlay('not_here')}
             ORDER BY not_here.created_at, not_here.id`,
            gameId,
          )
        ).map((row) => ({
          id: row.id,
          itemId: row.item_id,
          entryId: row.entry_id,
          mapId: row.map_id,
          door: row.door,
        })),
      ),

    /** The item is not for this. It isn't suggested there again. */
    setNotHere: (gameId: string, itemId: string, { entryId, mapId, door }: TrySpot): Promise<string> =>
      db.transaction(async (sql) => {
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO not_here
             (id, game_id, playthrough_id, item_id, entry_id, map_id, door, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          itemId,
          entryId,
          mapId,
          door,
          at,
          at,
        );
        return id;
      }),

    putBackHere: (id: string) => takeBack('not_here', id),
  };
}

export type GoingRepository = ReturnType<typeof createGoingRepository>;
