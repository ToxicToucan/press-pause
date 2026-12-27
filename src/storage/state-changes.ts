import { today } from '@/domain/dates';
import type { PlayState } from '@/domain/game';

import type { Sql } from './database';
import type { RecordTools } from './games';

/**
 * Where a change of play state came from. `file` is a list that was brought in, or many games changed at
 * once, which says nothing about when they were played. `before` is what an older journal still knew, and can be off.
 */
export type StateSource = 'hand' | 'session' | 'playthrough' | 'file' | 'before';

export type StateChange = {
  id: string;
  gameId: string;
  /** Null until something is written about the game, which starts its first playthrough. */
  playthroughId: string | null;
  /** Null when nobody knows what it was. */
  was: PlayState | null;
  state: PlayState;
  at: string;
  source: StateSource;
};

type Change = {
  gameId: string;
  was: PlayState | null;
  state: PlayState;
  source: Exclude<StateSource, 'before'>;
  /** The day it put in Finished on by itself. */
  filledDay?: string | null;
  /** The current one when left out. */
  playthroughId?: string;
};

const currentRun = (gameId: string) =>
  `(SELECT id FROM playthroughs WHERE game_id = ${gameId} AND is_current = 1 AND deleted_at IS NULL)`;

/** Remembers one change. Switching between playthroughs isn't one, so it never comes here. */
export async function noteChange(sql: Sql, { now, newId }: RecordTools, change: Change): Promise<void> {
  await sql.run(
    `INSERT INTO state_changes (id, game_id, playthrough_id, was, state, source, filled_day, changed_at)
     VALUES (?1, ?2, coalesce(?3, ${currentRun('?2')}), ?4, ?5, ?6, ?7, ?8)`,
    newId(),
    change.gameId,
    change.playthroughId ?? null,
    change.was,
    change.state,
    change.source,
    change.filledDay ?? null,
    now().toISOString(),
  );
}

type Newest = { id: string; was: string | null; state: string; filled: string | null; at: string };

/** The newest change of the playthrough that is open. */
const newestChange = (sql: Sql, gameId: string) =>
  sql.first<Newest>(
    `SELECT id, was, state, filled_day AS filled, changed_at AS at FROM state_changes
     WHERE game_id = ?1 AND playthrough_id IS ${currentRun('?1')}
     ORDER BY changed_at DESC, rowid DESC LIMIT 1`,
    gameId,
  );

/** The day that Beaten put in Finished on today, when that is still what it says. */
export async function filledToday(
  sql: Sql,
  { now }: RecordTools,
  gameId: string,
  finishedOn: string | null,
): Promise<boolean> {
  const newest = await newestChange(sql, gameId);
  return newest?.filled != null && newest.filled === finishedOn && newest.filled === today(now());
}

/** Takes the newest change out, for Undo. Null when that was another one. */
export async function dropChange(
  sql: Sql,
  gameId: string,
  was: PlayState,
  state: PlayState,
): Promise<{ filled: string | null } | null> {
  const newest = await newestChange(sql, gameId);
  if (newest?.was !== was || newest.state !== state) return null;
  await sql.run('DELETE FROM state_changes WHERE id = ?', newest.id);
  return { filled: newest.filled };
}

/** What was changed before the first playthrough began belongs to it. */
export const giveChangesToRun = (sql: Sql, gameId: string, playthroughId: string) =>
  sql.run(
    'UPDATE state_changes SET playthrough_id = ? WHERE game_id = ? AND playthrough_id IS NULL',
    playthroughId,
    gameId,
  );
