import type { Finish, TimeSpent } from '@/domain/numbers';
import {
  isForgotten,
  lengthOf,
  sittingLength,
  sittingPlays,
  toMinutes,
  totalLength,
  type Play,
  type PlayTime,
  type Sitting,
} from '@/domain/play-time';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import type { EntryRepository } from './entries';
import {
  currentRunOf,
  ensurePlaythrough,
  notInDeletedRun,
  otherExtraMinutes,
  type RecordTools,
} from './games';
import { noteChange } from './state-changes';

export type RunningGame = { gameId: string; title: string };

/** The stopping point a session became. Without minutes, its time stays where it was. */
type Kept = { id: string; minutes: number | null };

/** What the player wants to get done: to-dos they already have, and new ones. */
export type Goals = { picked: string[]; added: string[] };

type StartResult =
  /** Another game's timer was left on for hours, so the player has to say how long they played it. */
  { started: false; forgotten: RunningGame } | { started: true; paused: RunningGame | null };

/** Goals the player can see. One that was deleted keeps its place in case it comes back. */
const readGoals = async (sql: Sql, sittingId: string): Promise<string[]> =>
  (
    await sql.all<{ id: string }>(
      `SELECT entries.id FROM sitting_goals
       JOIN entries ON entries.id = sitting_goals.entry_id AND entries.deleted_at IS NULL
       WHERE sitting_goals.sitting_id = ? ORDER BY sitting_goals.rowid`,
      sittingId,
    )
  ).map(({ id }) => id);

async function openSitting(sql: Sql, gameId: string): Promise<Sitting | null> {
  const row = await sql.first<{ id: string }>(
    'SELECT id FROM sittings WHERE game_id = ? AND ended_at IS NULL',
    gameId,
  );
  return row && { id: row.id, goalIds: await readGoals(sql, row.id) };
}

export async function readPlayTime(sql: Sql, gameId: string): Promise<PlayTime> {
  const plays = await sql.all<Play>(
    `SELECT id, started_at AS startedAt, ended_at AS endedAt, confirmed_at AS confirmedAt,
       sitting_id AS sittingId FROM plays
     WHERE game_id = ? AND session_id IS NULL AND deleted_at IS NULL AND ${notInDeletedRun('plays')}
     ORDER BY started_at, id`,
    gameId,
  );
  const other = await sql.first<{ minutes: number }>(
    `SELECT coalesce((
         SELECT sum(minutes) FROM sessions
         WHERE game_id = ?1 AND deleted_at IS NULL AND ${notInDeletedRun('sessions')}
       ), 0) + ${otherExtraMinutes('?1')}
       + coalesce((SELECT extra_minutes FROM library_entries WHERE game_id = ?1), 0) AS minutes`,
    gameId,
  );
  return { sitting: await openSitting(sql, gameId), plays, otherMinutes: other?.minutes ?? 0 };
}

/** Every day a game was finished, once for each playthrough. */
export const readFinishes = (sql: Sql): Promise<Finish[]> =>
  sql.all<Finish>(
    `SELECT game_id AS gameId, finished_on AS day FROM library_entries
     JOIN games ON games.id = game_id AND games.deleted_at IS NULL
     WHERE finished_on IS NOT NULL
     UNION ALL
     SELECT game_id, finished_on FROM playthroughs
     JOIN games ON games.id = game_id AND games.deleted_at IS NULL
     WHERE finished_on IS NOT NULL AND is_current = 0 AND playthroughs.deleted_at IS NULL`,
  );

/**
 * Ends the open session. With `kept` its time moves to that stopping point,
 * which holds it from then on. Otherwise the time only stays in the total.
 */
export async function endSitting(sql: Sql, gameId: string, now: Date, kept?: Kept): Promise<void> {
  const at = now.toISOString();
  const time = await readPlayTime(sql, gameId);
  for (const { id } of sittingPlays(time)) {
    await sql.run(
      `UPDATE plays SET ended_at = coalesce(ended_at, ?), session_id = ?, updated_at = ?,
         version = version + 1 WHERE id = ?`,
      at,
      kept && kept.minutes !== null ? kept.id : null,
      at,
      id,
    );
  }
  await sql.run(
    `UPDATE sittings SET ended_at = ?, session_id = ?, updated_at = ?, version = version + 1
     WHERE game_id = ? AND ended_at IS NULL`,
    at,
    kept?.id ?? null,
    at,
    gameId,
  );
}

/** Start and Pause. Only times are saved, so nothing has to run while the app is closed. */
export function createPlayTimeRepository(db: Database, tools: RecordTools, entries: EntryRepository) {
  const { now, newId } = tools;

  const runningGame = (sql: Sql) =>
    sql.first<RunningGame & Omit<Play, 'sittingId'>>(
      `SELECT games.id AS gameId, games.title, plays.id, plays.started_at AS startedAt,
         plays.ended_at AS endedAt, plays.confirmed_at AS confirmedAt
       FROM plays JOIN games ON games.id = plays.game_id
       WHERE plays.ended_at IS NULL AND plays.deleted_at IS NULL`,
    );

  const end = (sql: Sql, id: string, at: string) =>
    sql.run('UPDATE plays SET ended_at = ?, updated_at = ?, version = version + 1 WHERE id = ?', at, at, id);

  const insert = async (
    sql: Sql,
    { gameId, sittingId }: { gameId: string; sittingId: string },
    startedAt: string,
    endedAt: string | null,
  ) => {
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO plays (id, game_id, playthrough_id, sitting_id, started_at, ended_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      gameId,
      playthrough.id,
      sittingId,
      startedAt,
      endedAt,
      at,
      at,
    );
  };

  const isTimed = async (sql: Sql) =>
    (await sql.first<{ value: string }>("SELECT value FROM settings WHERE key = 'timer'"))?.value !== 'off';

  /** Opens a session unless one is open, and adds goals to it. Returns its id. */
  const open = async (sql: Sql, gameId: string, goals: Goals): Promise<string> => {
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    let id = (await openSitting(sql, gameId))?.id;
    if (!id) {
      id = newId();
      const at = now().toISOString();
      await sql.run(
        `INSERT INTO sittings (id, game_id, playthrough_id, started_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        gameId,
        playthrough.id,
        at,
        at,
        at,
      );
    }
    const added: string[] = [];
    for (const text of goals.added) {
      added.push((await entries.addIn(sql, { gameId, kind: 'todo', text })).id);
    }
    for (const goal of [...goals.picked, ...added]) {
      await sql.run(
        `INSERT INTO sitting_goals (sitting_id, entry_id)
         SELECT ?, id FROM entries WHERE id = ? AND game_id = ? AND deleted_at IS NULL
         ON CONFLICT DO NOTHING`,
        id,
        goal,
        gameId,
      );
    }
    return id;
  };

  return {
    find: (gameId: string): Promise<PlayTime> => db.read((sql) => readPlayTime(sql, gameId)),

    running: (): Promise<RunningGame | null> => db.read(runningGame),

    /** The games with a session that hasn't ended, whether or not the timer is on. */
    openGames: (): Promise<string[]> =>
      db.read(async (sql) =>
        (
          await sql.all<{ id: string }>(
            `SELECT games.id FROM sittings JOIN games ON games.id = sittings.game_id
             WHERE sittings.ended_at IS NULL AND games.deleted_at IS NULL ORDER BY sittings.started_at DESC`,
          )
        ).map(({ id }) => id),
      ),

    /** The goals of the last session that ended in this playthrough, to offer what is left of them again. */
    lastGoals: (gameId: string): Promise<string[]> =>
      db.read(async (sql) => {
        const last = await sql.first<{ id: string }>(
          `SELECT id FROM sittings WHERE game_id = ?1 AND ended_at IS NOT NULL
             AND playthrough_id = ${currentRunOf('?1')}
             AND EXISTS (SELECT 1 FROM sitting_goals WHERE sitting_id = sittings.id)
           ORDER BY ended_at DESC LIMIT 1`,
          gameId,
        );
        return last ? readGoals(sql, last.id) : [];
      }),

    /** All time with a day, over every playthrough. A timer that is on counts once it is paused. */
    listSpent: (): Promise<TimeSpent[]> =>
      db.read((sql) =>
        sql.all<TimeSpent>(
          `SELECT sessions.game_id AS gameId, played_at AS at, minutes FROM sessions
           JOIN games ON games.id = sessions.game_id AND games.deleted_at IS NULL
           WHERE sessions.deleted_at IS NULL AND ${notInDeletedRun('sessions')}
           UNION ALL
           SELECT plays.game_id, started_at, (julianday(ended_at) - julianday(started_at)) * 1440 FROM plays
           JOIN games ON games.id = plays.game_id AND games.deleted_at IS NULL
           WHERE plays.deleted_at IS NULL AND plays.session_id IS NULL AND ended_at IS NOT NULL
             AND ${notInDeletedRun('plays')}`,
        ),
      ),

    /** Every day a game was finished, once for each playthrough. */
    listFinished: (): Promise<Finish[]> => db.read(readFinishes),

    /** Games beaten in any playthrough. Starting a replay doesn't undo that. */
    listBeaten: (): Promise<string[]> =>
      db.read(async (sql) =>
        (
          await sql.all<{ id: string }>(
            `SELECT game_id AS id FROM library_entries WHERE play_state = 'beaten'
             UNION
             SELECT game_id FROM playthroughs
             WHERE play_state = 'beaten' AND is_current = 0 AND deleted_at IS NULL`,
          )
        ).map(({ id }) => id),
      ),

    /** Ends the session without writing anything down. `draft` is the one it leaves behind. */
    end: (gameId: string, draft?: string): Promise<void> =>
      db.transaction(async (sql) => {
        await endSitting(sql, gameId, now());
        if (draft) await retireDraft(sql, draft);
      }),

    /**
     * Turns the timer on, and opens a session when there is none. One game runs
     * at a time, so this pauses the other and leaves its session open. A player
     * who turned the timer off only gets the session.
     */
    start: (gameId: string, goals: Goals = { picked: [], added: [] }): Promise<StartResult> =>
      db.transaction(async (sql) => {
        const at = now();
        const other = await runningGame(sql);
        if (other?.gameId === gameId) {
          await open(sql, gameId, goals);
          return { started: true, paused: null };
        }
        const { gameId: otherId, title } = other ?? { gameId: '', title: '' };
        if (other && isForgotten(other, at.getTime())) {
          return { started: false, forgotten: { gameId: otherId, title } };
        }
        if (other) await end(sql, other.id, at.toISOString());
        const sittingId = await open(sql, gameId, goals);
        if (await isTimed(sql)) await insert(sql, { gameId, sittingId }, at.toISOString(), null);
        const isNew = await sql.first(
          "SELECT 1 FROM library_entries WHERE game_id = ? AND play_state = 'notStarted'",
          gameId,
        );
        if (isNew) {
          await sql.run(
            `UPDATE library_entries SET play_state = 'playing', updated_at = ?, version = version + 1
             WHERE game_id = ?`,
            at.toISOString(),
            gameId,
          );
          await noteChange(sql, tools, { gameId, was: 'notStarted', state: 'playing', source: 'session' });
        }
        return { started: true, paused: other && { gameId: otherId, title } };
      }),

    /** Goals for the session that is open. The timer stays as it is. */
    addGoals: (gameId: string, goals: Goals): Promise<void> =>
      db.transaction(async (sql) => {
        if (await openSitting(sql, gameId)) await open(sql, gameId, goals);
      }),

    pause: (gameId: string): Promise<void> =>
      db.transaction(async (sql) => {
        const other = await runningGame(sql);
        if (other?.gameId === gameId) await end(sql, other.id, now().toISOString());
      }),

    /**
     * Whether sessions are timed from now on. Turning it off stops the timer that is on, keeps every
     * time there is, and leaves the session open. Returns the game whose timer was left on for hours, if
     * any. Then nothing changes, because the player has to say how long they played it first.
     */
    setTimed: (timed: boolean): Promise<RunningGame | null> =>
      db.transaction(async (sql) => {
        const at = now();
        const running = timed ? null : await runningGame(sql);
        if (running && isForgotten(running, at.getTime())) {
          return { gameId: running.gameId, title: running.title };
        }
        if (running) await end(sql, running.id, at.toISOString());
        await sql.run(
          `INSERT INTO settings (key, value, updated_at) VALUES ('timer', ?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          timed ? 'on' : 'off',
          at.toISOString(),
        );
        return null;
      }),

    /** The player says a long stretch is right so far. */
    keepGoing: (gameId: string): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now().toISOString();
        await sql.run(
          `UPDATE plays SET confirmed_at = ?, updated_at = ?, version = version + 1
           WHERE game_id = ? AND ended_at IS NULL AND deleted_at IS NULL`,
          at,
          at,
          gameId,
        );
      }),

    /** Replaces this sitting with one of the given length. A forgotten timer also stops. */
    setSitting: (gameId: string, minutes: number): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now();
        const time = await readPlayTime(sql, gameId);
        const sitting = sittingPlays(time);
        if (!time.sitting || sitting.length === 0) return;
        const owner = { gameId, sittingId: time.sitting.id };
        const last = sitting[sitting.length - 1];
        const length = minutes * 60_000;
        for (const { id } of sitting) {
          await sql.run(
            `UPDATE plays SET ended_at = coalesce(ended_at, ?1), deleted_at = ?1, updated_at = ?1,
               version = version + 1 WHERE id = ?2`,
            at.toISOString(),
            id,
          );
        }
        const iso = (time: number) => new Date(time).toISOString();
        if (isForgotten(last, at.getTime())) {
          const start = new Date(sitting[0].startedAt).getTime();
          await insert(sql, owner, iso(start), iso(start + length));
        } else {
          const until = last.endedAt ? new Date(last.endedAt).getTime() : at.getTime();
          await insert(sql, owner, iso(until - length), last.endedAt);
        }
      }),

    /** Makes this sitting longer, or shorter down to nothing. It keeps running or stays paused. */
    moveSitting: (gameId: string, minutes: number): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now();
        // The newest stretch first. Time taken off comes from the ones before it once that is empty.
        const sitting = sittingPlays(await readPlayTime(sql, gameId)).reverse();
        let left = minutes * 60_000;
        for (const play of sitting) {
          const by = Math.max(left, -lengthOf(play, at.getTime()));
          left -= by;
          if (by === 0) continue;
          await sql.run(
            'UPDATE plays SET started_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
            new Date(new Date(play.startedAt).getTime() - by).toISOString(),
            at.toISOString(),
            play.id,
          );
        }
      }),

    /** For hours played before the app, or a total that is simply wrong. */
    setTotal: (gameId: string, minutes: number): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now();
        const time = await readPlayTime(sql, gameId);
        const difference =
          minutes - toMinutes(totalLength({ ...time, otherMinutes: 0 }, at.getTime())) - time.otherMinutes;
        await sql.run(
          `UPDATE library_entries SET extra_minutes = extra_minutes + ?, updated_at = ?, version = version + 1
           WHERE game_id = ?`,
          difference,
          at.toISOString(),
          gameId,
        );
      }),

    /** Whole minutes of this sitting, or null when there is nothing sure to say. */
    sittingMinutes: (gameId: string): Promise<number | null> =>
      db.read(async (sql) => {
        const at = now().getTime();
        const time = await readPlayTime(sql, gameId);
        if (time.plays.some((play) => isForgotten(play, at))) return null;
        return toMinutes(sittingLength(time, at)) || null;
      }),
  };
}

export type PlayTimeRepository = ReturnType<typeof createPlayTimeRepository>;
