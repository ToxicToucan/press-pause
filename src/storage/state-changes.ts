/** Notes down each change of play state, and each time a game was finished. */

import { today } from '@/domain/basics/dates';
import type { PlayState } from '@/domain/games/game';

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
  /** The day it put in Finished on by itself, or nothing (`''`) when it took one away. */
  filledDay?: string | null;
  /** The current one when left out. */
  playthroughId?: string;
};

const currentRun = (gameId: string) =>
  `(SELECT id FROM playthroughs WHERE game_id = ${gameId} AND is_current = 1 AND deleted_at IS NULL)`;

/** Remembers one change. Switching between playthroughs isn't one, so it never comes here. */
export async function noteChange(sql: Sql, { now, newId }: RecordTools, change: Change): Promise<void> {
  const id = newId();
  const at = now().toISOString();
  await sql.run(
    `INSERT INTO state_changes (id, game_id, playthrough_id, was, state, source, filled_day, changed_at)
     VALUES (?1, ?2, coalesce(?3, ${currentRun('?2')}), ?4, ?5, ?6, ?7, ?8)`,
    id,
    change.gameId,
    change.playthroughId ?? null,
    change.was,
    change.state,
    change.source,
    change.filledDay ?? null,
    at,
  );
  if (change.state === 'beaten') await noteFinish(sql, newId(), change, id, at);
}

/**
 * Counts a playthrough as finished, once. One that goes to Beaten straight from Haven't started was most
 * likely finished before it was added, unless Finished on was filled in because it was played here.
 */
async function noteFinish(sql: Sql, id: string, change: Change, changeId: string, at: string) {
  const { gameId, was, source, filledDay, playthroughId } = change;
  const isPlayed = source !== 'file' && ((was !== null && was !== 'notStarted') || Boolean(filledDay));
  await sql.run(
    `INSERT OR IGNORE INTO finishes (id, of_game, of_run, change_id, kind, finished_at)
     SELECT ?1, ?2, coalesce(?3, ${currentRun('?2')}), ?4, ?5, ?6
     WHERE ?2 NOT IN (SELECT value FROM settings WHERE key = 'sampleGame')`,
    id,
    gameId,
    playthroughId ?? null,
    changeId,
    isPlayed ? 'played' : 'before',
    at,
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

/**
 * Takes the newest change out, for Undo. Null when that was another one. `filled` is the day it filled in,
 * and `emptied` the one that leaving Beaten took away.
 */
export async function dropChange(
  sql: Sql,
  gameId: string,
  was: PlayState,
  state: PlayState,
): Promise<{ filled: string | null; emptied: string | null } | null> {
  const newest = await newestChange(sql, gameId);
  if (newest?.was !== was || newest.state !== state) return null;
  await sql.run('DELETE FROM finishes WHERE change_id = ?', newest.id);
  await sql.run('DELETE FROM state_changes WHERE id = ?', newest.id);
  // The day itself is with the change to Beaten, which filled it in.
  const last = newest.filled === '' ? await newestChange(sql, gameId) : null;
  return { filled: newest.filled, emptied: last?.filled || null };
}

/**
 * After a change was undone: the state began when it did before, or a game set to Playing long ago would
 * come first in Now playing.
 */
export async function putBackStateTime(sql: Sql, gameId: string, state: PlayState): Promise<void> {
  const newest = await newestChange(sql, gameId);
  if (newest?.state !== state) return;
  await sql.run('UPDATE library_entries SET state_changed_at = ? WHERE game_id = ?', newest.at, gameId);
}

/** For a game that was added by a list. One that was finished by hand since then still counts. */
export const dropFinishesFromFile = (sql: Sql, gameId: string): Promise<unknown> =>
  sql.run(
    `DELETE FROM finishes WHERE change_id IN
       (SELECT id FROM state_changes WHERE game_id = ? AND source = 'file')`,
    gameId,
  );

/** What was changed before the first playthrough began belongs to it. */
export async function giveChangesToRun(sql: Sql, gameId: string, playthroughId: string): Promise<void> {
  await sql.run(
    'UPDATE state_changes SET playthrough_id = ? WHERE game_id = ? AND playthrough_id IS NULL',
    playthroughId,
    gameId,
  );
  await sql.run('UPDATE finishes SET of_run = ? WHERE of_game = ? AND of_run IS NULL', playthroughId, gameId);
}
