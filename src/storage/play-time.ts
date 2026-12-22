import {
  currentSitting,
  isForgotten,
  sittingLength,
  toMinutes,
  totalLength,
  type Play,
  type PlayTime,
} from '@/domain/play-time';

import type { Database, Sql } from './database';
import { ensurePlaythrough, type RecordTools } from './games';

export type RunningGame = { gameId: string; title: string };

type StartResult =
  /** Another game's timer was left on for hours, so the player has to say how long they played it. */
  { started: false; forgotten: RunningGame } | { started: true; paused: RunningGame | null };

export async function readPlayTime(sql: Sql, gameId: string): Promise<PlayTime> {
  const plays = await sql.all<Play>(
    `SELECT id, started_at AS startedAt, ended_at AS endedAt, confirmed_at AS confirmedAt FROM plays
     WHERE game_id = ? AND session_id IS NULL AND deleted_at IS NULL ORDER BY started_at, id`,
    gameId,
  );
  const other = await sql.first<{ minutes: number }>(
    `SELECT coalesce((SELECT sum(minutes) FROM sessions WHERE game_id = ?1 AND deleted_at IS NULL), 0)
       + coalesce((SELECT extra_minutes FROM library_entries WHERE game_id = ?1), 0) AS minutes`,
    gameId,
  );
  return { plays, otherMinutes: other?.minutes ?? 0 };
}

/**
 * Gives this sitting to a stopping point, which then holds its time. Without
 * minutes, or for another day, the time stays where it was.
 */
export async function claimSitting(
  sql: Sql,
  { id, gameId, minutes }: { id: string; gameId: string; minutes: number | null },
  now: Date,
): Promise<void> {
  const at = now.toISOString();
  const { plays } = await readPlayTime(sql, gameId);
  for (const play of currentSitting(plays, now.getTime())) {
    await sql.run(
      `UPDATE plays SET ended_at = coalesce(ended_at, ?), session_id = ?, updated_at = ?,
         version = version + 1 WHERE id = ?`,
      at,
      minutes === null ? null : id,
      at,
      play.id,
    );
  }
}

/** Start and Pause. Only times are saved, so nothing has to run while the app is closed. */
export function createPlayTimeRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const runningGame = (sql: Sql) =>
    sql.first<RunningGame & Play>(
      `SELECT games.id AS gameId, games.title, plays.id, plays.started_at AS startedAt,
         plays.ended_at AS endedAt, plays.confirmed_at AS confirmedAt
       FROM plays JOIN games ON games.id = plays.game_id
       WHERE plays.ended_at IS NULL AND plays.deleted_at IS NULL`,
    );

  const end = (sql: Sql, id: string, at: string) =>
    sql.run('UPDATE plays SET ended_at = ?, updated_at = ?, version = version + 1 WHERE id = ?', at, at, id);

  const insert = async (sql: Sql, gameId: string, startedAt: string, endedAt: string | null) => {
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO plays (id, game_id, playthrough_id, started_at, ended_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      gameId,
      playthrough.id,
      startedAt,
      endedAt,
      at,
      at,
    );
  };

  return {
    find: (gameId: string): Promise<PlayTime> => db.read((sql) => readPlayTime(sql, gameId)),

    running: (): Promise<RunningGame | null> => db.read(runningGame),

    /** One game runs at a time, so starting this one pauses the other. */
    start: (gameId: string): Promise<StartResult> =>
      db.transaction(async (sql) => {
        const at = now();
        const other = await runningGame(sql);
        if (other?.gameId === gameId) return { started: true, paused: null };
        const { gameId: otherId, title } = other ?? { gameId: '', title: '' };
        if (other && isForgotten(other, at.getTime())) {
          return { started: false, forgotten: { gameId: otherId, title } };
        }
        if (other) await end(sql, other.id, at.toISOString());
        await insert(sql, gameId, at.toISOString(), null);
        await sql.run(
          `UPDATE library_entries SET play_state = 'playing', updated_at = ?, version = version + 1
           WHERE game_id = ? AND play_state = 'notStarted'`,
          at.toISOString(),
          gameId,
        );
        return { started: true, paused: other && { gameId: otherId, title } };
      }),

    pause: (gameId: string): Promise<void> =>
      db.transaction(async (sql) => {
        const other = await runningGame(sql);
        if (other?.gameId === gameId) await end(sql, other.id, now().toISOString());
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
        const { plays } = await readPlayTime(sql, gameId);
        const sitting = currentSitting(plays, at.getTime());
        if (sitting.length === 0) return;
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
          await insert(sql, gameId, iso(start), iso(start + length));
        } else {
          const until = last.endedAt ? new Date(last.endedAt).getTime() : at.getTime();
          await insert(sql, gameId, iso(until - length), last.endedAt);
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
