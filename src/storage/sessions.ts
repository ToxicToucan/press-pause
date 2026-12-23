import { parseSessionDetails, type Session, type SessionDetails } from '@/domain/session';

import type { Database, Sql } from './database';
import { ensurePlaythrough, type RecordTools } from './games';
import { readHider } from './hidden';
import { claimSitting } from './play-time';

type SessionRow = {
  id: string;
  game_id: string;
  place: string | null;
  doing: string | null;
  next_step: string | null;
  accomplished: string | null;
  notes: string | null;
  played_at: string;
  minutes: number | null;
  created_at: string;
  updated_at: string;
};

const toSession = (row: SessionRow): Session => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  place: row.place,
  doing: row.doing,
  nextStep: row.next_step,
  accomplished: row.accomplished,
  notes: row.notes,
  playedAt: row.played_at,
  minutes: row.minutes,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Only the current playthrough, like entries. */
const selectSessions = `
  SELECT sessions.* FROM sessions
  JOIN games ON games.id = sessions.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = sessions.playthrough_id AND playthroughs.is_current = 1
  WHERE sessions.deleted_at IS NULL`;

export function createSessionRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const mustRead = async (sql: Sql, id: string): Promise<Session> => {
    const row = await sql.first<SessionRow>(`${selectSessions} AND sessions.id = ?`, id);
    if (!row) throw new Error('This session is no longer in the journal.');
    return toSession(row);
  };

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE sessions SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Last played first. */
    list: (gameId: string): Promise<Session[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<SessionRow>(
          `${selectSessions} AND sessions.game_id = ?
           ORDER BY sessions.played_at DESC, sessions.created_at DESC, sessions.id`,
          gameId,
        );
        const hider = await readHider(sql, gameId);
        return rows.map((row) => hider('session', toSession(row)));
      }),

    find: (id: string): Promise<Session | null> =>
      db.read(async (sql) => {
        const row = await sql.first<SessionRow>(`${selectSessions} AND sessions.id = ?`, id);
        return row && (await readHider(sql, row.game_id))('session', toSession(row));
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (id: string): Promise<Session | null> =>
      db.read(async (sql) => {
        const row = await sql.first<SessionRow>(`${selectSessions} AND sessions.id = ?`, id);
        return row && toSession(row);
      }),

    /** For a page that is about to save. Saving the same id twice keeps one session. */
    newId,

    /** `timed` when it ends what the timer is counting, so that time moves to the stopping point. */
    add(input: SessionDetails & { id: string; gameId: string; timed?: boolean }): Promise<Session> {
      return db.transaction(async (sql) => {
        const details = parseSessionDetails(input);
        const playthrough = await ensurePlaythrough(sql, input.gameId, tools);
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO sessions
             (id, game_id, playthrough_id, place, doing, next_step, accomplished, notes, played_at,
              minutes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
          input.id,
          input.gameId,
          playthrough.id,
          details.place,
          details.doing,
          details.nextStep,
          details.accomplished,
          details.notes,
          details.playedAt,
          details.minutes,
          at,
          at,
        );
        if (input.timed) await claimSitting(sql, { ...input, minutes: details.minutes }, now());
        return mustRead(sql, input.id);
      });
    },

    edit(id: string, input: SessionDetails): Promise<Session> {
      return db.transaction(async (sql) => {
        const details = parseSessionDetails(input);
        await mustRead(sql, id);
        await sql.run(
          `UPDATE sessions SET place = ?, doing = ?, next_step = ?, accomplished = ?, notes = ?,
             played_at = ?, minutes = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          details.place,
          details.doing,
          details.nextStep,
          details.accomplished,
          details.notes,
          details.playedAt,
          details.minutes,
          now().toISOString(),
          id,
        );
        return mustRead(sql, id);
      });
    },

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
