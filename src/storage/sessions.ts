/** Stopping points: what the player wrote when they stopped, and what's next. */

import { GoneError } from '@/domain/basics/errors';
import { parseSessionDetails, type Session, type SessionDetails } from '@/domain/sessions/session';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';
import { checkIsTodo } from './goings';
import { endSitting } from './play-time';

type SessionRow = {
  id: string;
  game_id: string;
  place: string | null;
  doing: string | null;
  next_step: string | null;
  accomplished: string | null;
  notes: string | null;
  save_slot: string | null;
  played_at: string;
  minutes: number | null;
  created_at: string;
  updated_at: string;
  /** Ids with commas between them. */
  goals: string | null;
  next_todo: string | null;
};

/** A row as the rest of the app knows it. */
const toSession = (row: SessionRow): Session => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  goalIds: row.goals?.split(',') ?? [],
  place: row.place,
  doing: row.doing,
  nextStep: row.next_step,
  nextTodoId: row.next_todo,
  accomplished: row.accomplished,
  notes: row.notes,
  saveSlot: row.save_slot,
  playedAt: row.played_at,
  minutes: row.minutes,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Only the current playthrough, like entries. */
const selectSessions = `
  SELECT sessions.*, (
    SELECT group_concat(entry_id) FROM sitting_goals
    JOIN sittings ON sittings.id = sitting_goals.sitting_id WHERE sittings.session_id = sessions.id
  ) AS goals, (
    SELECT entry_id FROM goings WHERE goings.session_id = sessions.id AND goings.deleted_at IS NULL
    ORDER BY goings.created_at DESC, goings.id LIMIT 1
  ) AS next_todo FROM sessions
  JOIN games ON games.id = sessions.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = sessions.playthrough_id AND playthroughs.is_current = 1
  WHERE sessions.deleted_at IS NULL`;

/**
 * Did nothing change in the words of a session? Then saving it again isn't a change, and the sync has
 * nothing to send.
 */
const isSameText = (saved: SessionRow, words: Omit<SessionDetails, 'playedAt' | 'minutes'>) =>
  saved.place === words.place &&
  saved.doing === words.doing &&
  saved.next_step === words.nextStep &&
  saved.next_todo === (words.nextTodoId ?? null) &&
  saved.accomplished === words.accomplished &&
  saved.notes === words.notes &&
  saved.save_slot === (words.saveSlot ?? null);

/** Everything the app can do with stopping points. */
export function createSessionRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const mustRead = async (sql: Sql, id: string): Promise<Session> => {
    const row = await sql.first<SessionRow>(`${selectSessions} AND sessions.id = ?`, id);
    if (!row) throw new GoneError('session');
    return toSession(row);
  };

  /** Nothing differs from what is in the journal, so saving it again would add nothing. */
  const isSaved = (saved: SessionRow, details: SessionDetails) =>
    isSameText(saved, details) && saved.played_at === details.playedAt && saved.minutes === details.minutes;

  /** The to-do a session leads to is a row in `goings`, so its words are only ever on the to-do. */
  async function setNextTodo(sql: Sql, id: string, todo: string | null): Promise<void> {
    const saved = await sql.first<{ id: string; entry_id: string | null }>(
      'SELECT id, entry_id FROM goings WHERE session_id = ? AND deleted_at IS NULL',
      id,
    );
    if ((saved?.entry_id ?? null) === todo) return;
    if (!todo) {
      await sql.run('DELETE FROM goings WHERE id = ?', saved!.id);
      return;
    }
    await checkIsTodo(sql, id, todo);
    if (saved) {
      await sql.run(
        'UPDATE goings SET entry_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        todo,
        now().toISOString(),
        saved.id,
      );
      return;
    }
    await sql.run(
      `INSERT INTO goings (id, game_id, playthrough_id, entry_id, session_id, created_at, updated_at)
       SELECT ?, game_id, playthrough_id, ?, id, created_at, created_at FROM sessions WHERE id = ?`,
      newId(),
      todo,
      id,
    );
  }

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

    /**
     * What became of a draft found when a page opens. The app can stop after a save and before the draft
     * is gone, and builds up to 92 then used its id again. `changed` has words that were never saved.
     */
    recognize: (
      id: string,
      words: Omit<SessionDetails, 'playedAt' | 'minutes'>,
    ): Promise<'unsaved' | 'saved' | 'changed'> =>
      db.read(async (sql) => {
        const saved = await sql.first<SessionRow>(
          `SELECT *, (SELECT entry_id FROM goings WHERE session_id = sessions.id AND deleted_at IS NULL)
             AS next_todo
           FROM sessions WHERE id = ?`,
          id,
        );
        if (!saved) return 'unsaved';
        const tidy = (text: string | null) => text?.trim() || null;
        const { place, doing, nextStep, nextTodoId, accomplished, notes, saveSlot = null } = words;
        return isSameText(saved, {
          place: tidy(place),
          doing: tidy(doing),
          nextStep: tidy(nextStep),
          nextTodoId,
          accomplished: tidy(accomplished),
          notes: tidy(notes),
          saveSlot: tidy(saveSlot),
        })
          ? 'saved'
          : 'changed';
      }),

    /**
     * `ends` when it closes the open session, so that time moves to the stopping point. `draft` is the
     * one it was written in, and goes in the same save. The same thing sent twice is kept once, and
     * leaves a session that was started since alone. Other words under a used id become a new one.
     */
    add(
      input: SessionDetails & { id: string; gameId: string; ends?: boolean; draft?: string },
    ): Promise<Session> {
      return db.transaction(async (sql) => {
        const details = parseSessionDetails(input);
        if (input.draft) await retireDraft(sql, input.draft);
        const isTaken = await sql.first('SELECT 1 FROM sessions WHERE id = ?', input.id);
        const twin = isTaken
          ? await sql.first<SessionRow>(`${selectSessions} AND sessions.id = ?`, input.id)
          : null;
        if (twin && twin.game_id === input.gameId && isSaved(twin, details)) return toSession(twin);
        const id = isTaken ? newId() : input.id;
        const playthrough = await ensurePlaythrough(sql, input.gameId, tools);
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO sessions
             (id, game_id, playthrough_id, place, doing, next_step, accomplished, notes, save_slot,
              played_at, minutes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.gameId,
          playthrough.id,
          details.place,
          details.doing,
          details.nextStep,
          details.accomplished,
          details.notes,
          details.saveSlot ?? null,
          details.playedAt,
          details.minutes,
          at,
          at,
        );
        await setNextTodo(sql, id, details.nextTodoId ?? null);
        if (input.ends) await endSitting(sql, input.gameId, now(), { id, minutes: details.minutes });
        return mustRead(sql, id);
      });
    },

    edit(id: string, input: SessionDetails, draft?: string): Promise<Session> {
      return db.transaction(async (sql) => {
        const details = parseSessionDetails(input);
        await mustRead(sql, id);
        if (draft) await retireDraft(sql, draft);
        await sql.run(
          `UPDATE sessions SET place = ?, doing = ?, next_step = ?, accomplished = ?, notes = ?, save_slot = ?,
             played_at = ?, minutes = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          details.place,
          details.doing,
          details.nextStep,
          details.accomplished,
          details.notes,
          details.saveSlot ?? null,
          details.playedAt,
          details.minutes,
          now().toISOString(),
          id,
        );
        await setNextTodo(sql, id, details.nextTodoId ?? null);
        return mustRead(sql, id);
      });
    },

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
