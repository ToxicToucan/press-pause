/**
 * Starting another run through a game, and going back to an earlier one. The one that is open keeps
 * its state on the game itself, and switching trades the two.
 */

import { ValidationError } from '@/domain/basics/errors';
import { playStates, type PlayState } from '@/domain/games/game';
import { parseRun, runKinds, type Run, type RunDetails, type RunKind } from '@/domain/games/playthrough';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { noteChange } from './state-changes';

/**
 * What library_entries says about the current playthrough. The others keep theirs
 * on their own row, and switching trades the two.
 */
export const runColumns = [
  'play_state',
  'story',
  'overall',
  'score',
  'score_as',
  'part_stars',
  'review',
  'finished_on',
  'wants_replay',
  'extra_minutes',
] as const;

type RunRow = {
  id: string;
  game_id: string;
  kind: string | null;
  name: string | null;
  is_current: number;
  started_at: string;
  play_state: string | null;
  play_minutes: number;
};

type NewRun = RunDetails & {
  /** Copies the wikis, guides and videos saved for the whole game. */
  keepLinks: boolean;
};

const selectRuns = `
  SELECT playthroughs.id, playthroughs.game_id, kind, name, is_current, started_at,
    CASE is_current WHEN 1 THEN library_entries.play_state ELSE playthroughs.play_state END AS play_state,
    CASE is_current WHEN 1 THEN library_entries.extra_minutes ELSE playthroughs.extra_minutes END
      + coalesce((
          SELECT sum(minutes) FROM sessions WHERE playthrough_id = playthroughs.id AND deleted_at IS NULL
        ), 0)
      + coalesce((
          SELECT sum(julianday(ended_at) - julianday(started_at)) * 1440 FROM plays
          WHERE playthrough_id = playthroughs.id AND session_id IS NULL AND deleted_at IS NULL
        ), 0) + 0.001 AS play_minutes
  FROM playthroughs JOIN library_entries ON library_entries.game_id = playthroughs.game_id
  WHERE playthroughs.deleted_at IS NULL`;

/** From a row of the database to a playthrough. */
const toRun = (row: RunRow): Run => ({
  id: row.id,
  gameId: row.game_id,
  kind: row.kind && row.kind in runKinds ? (row.kind as RunKind) : 'first',
  name: row.name,
  isCurrent: row.is_current === 1,
  startedAt: row.started_at,
  playState: row.play_state && row.play_state in playStates ? (row.play_state as PlayState) : 'notStarted',
  playMinutes: Math.max(0, Math.floor(row.play_minutes)),
});

/** Half-written pages wait with the playthrough they were for. */
export async function tradeDrafts(sql: Sql, gameId: string, from: string, to: string): Promise<void> {
  await sql.run(
    `UPDATE drafts SET key = ?1 || key WHERE instr(key || '/', ?2) > 0 AND substr(key, 1, 4) <> 'run:'`,
    `run:${from}:`,
    `/${gameId}/`,
  );
  const prefix = `run:${to}:`;
  await sql.run(
    'UPDATE drafts SET key = substr(key, length(?1) + 1) WHERE substr(key, 1, length(?1)) = ?1',
    prefix,
  );
}

/** Everything the app can do with playthroughs. */
export function createPlaythroughRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const list = async (sql: Sql, gameId: string): Promise<Run[]> =>
    (
      await sql.all<RunRow>(
        `${selectRuns} AND playthroughs.game_id = ? ORDER BY playthroughs.created_at, playthroughs.rowid`,
        gameId,
      )
    ).map(toRun);

  const mustRead = async (sql: Sql, id: string): Promise<Run> => {
    const row = await sql.first<RunRow>(`${selectRuns} AND playthroughs.id = ?`, id);
    if (!row) throw new ValidationError('This playthrough is no longer here.');
    return toRun(row);
  };

  /** A session keeps its goals and its time in the playthrough it started in, so it has to end first. */
  async function checkNoSession(sql: Sql, gameId: string): Promise<void> {
    if (await sql.first('SELECT 1 FROM sittings WHERE game_id = ? AND ended_at IS NULL', gameId)) {
      throw new ValidationError('A session is still open. End it first.');
    }
  }

  /** Switches to another playthrough: the game's state goes to the one before, and this one's comes in. */
  async function makeCurrent(sql: Sql, to: Run): Promise<void> {
    const { gameId } = to;
    const from = await sql.first<{ id: string }>(
      'SELECT id FROM playthroughs WHERE game_id = ? AND is_current = 1 AND deleted_at IS NULL',
      gameId,
    );
    if (from?.id === to.id) return;
    await checkNoSession(sql, gameId);
    const at = now().toISOString();
    const columns = runColumns.join(', ');
    if (from) {
      await sql.run(
        `UPDATE playthroughs SET (${columns}) = (SELECT ${columns} FROM library_entries WHERE game_id = ?1),
           is_current = 0, updated_at = ?2, version = version + 1 WHERE id = ?3`,
        gameId,
        at,
        from.id,
      );
      await tradeDrafts(sql, gameId, from.id, to.id);
    }
    // One that came from another device before it was started has no play state of its own yet.
    const said = runColumns
      .map((name) => (name === 'play_state' ? `coalesce(${name}, 'notStarted')` : name))
      .join(', ');
    await sql.run(
      `UPDATE library_entries SET (${columns}) = (SELECT ${said} FROM playthroughs WHERE id = ?1),
         updated_at = ?2, version = version + 1 WHERE game_id = ?3`,
      to.id,
      at,
      gameId,
    );
    await sql.run(
      'UPDATE playthroughs SET is_current = 1, updated_at = ?, version = version + 1 WHERE id = ?',
      at,
      to.id,
    );
  }

  /** Copies, so that changing one later leaves the other playthrough alone. What was hidden stays hidden. */
  async function copyLinks(sql: Sql, from: string, to: string): Promise<void> {
    const links = await sql.all<{ id: string }>(
      `SELECT id FROM links WHERE playthrough_id = ? AND deleted_at IS NULL
         AND person_id IS NULL AND place_id IS NULL AND entry_id IS NULL ORDER BY created_at, id`,
      from,
    );
    const at = now().toISOString();
    for (const { id } of links) {
      const copy = newId();
      await sql.run(
        `INSERT INTO links (id, game_id, playthrough_id, kind, is_manual, url, label, language, start, is_main,
           created_at, updated_at)
         SELECT ?1, game_id, ?2, kind, is_manual, url, label, language, start, is_main, created_at, ?3
         FROM links WHERE id = ?4`,
        copy,
        to,
        at,
        id,
      );
      await sql.run(
        `INSERT INTO hidden_parts (record, record_id, game_id, parts, label, created_at, updated_at)
         SELECT record, ?1, game_id, parts, label, ?2, ?2
         FROM hidden_parts WHERE record = 'link' AND record_id = ?3`,
        copy,
        at,
        id,
      );
    }
  }

  return {
    /** Oldest first. Empty for a game nothing was written about yet. */
    list: (gameId: string): Promise<Run[]> => db.read((sql) => list(sql, gameId)),

    /**
     * Starts another playthrough with an empty journal and switches to it. The one
     * before keeps everything. The rating comes along, because it gives nothing away.
     */
    start: (gameId: string, { keepLinks, ...input }: NewRun): Promise<{ id: string; before: string }> =>
      db.transaction(async (sql) => {
        const { kind, name } = parseRun(input);
        await checkNoSession(sql, gameId);
        // What the player already said about the game belongs to the time before this one.
        const before = await ensurePlaythrough(sql, gameId, tools);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO playthroughs (id, game_id, edition_id, is_current, kind, name, play_state, score, score_as, part_stars,
             started_at, created_at, updated_at)
           VALUES (?1, ?2, ?3, 0, ?4, ?5, 'playing', (SELECT score FROM library_entries WHERE game_id = ?2),
             (SELECT score_as FROM library_entries WHERE game_id = ?2),
             (SELECT part_stars FROM library_entries WHERE game_id = ?2),
             ?6, ?6, ?6)`,
          id,
          gameId,
          before.editionId,
          kind,
          name,
          at,
        );
        await noteChange(sql, tools, {
          gameId,
          playthroughId: id,
          was: 'notStarted',
          state: 'playing',
          source: 'playthrough',
        });
        if (keepLinks) await copyLinks(sql, before.id, id);
        await makeCurrent(sql, await mustRead(sql, id));
        return { id, before: before.id };
      }),

    /** Shows this playthrough everywhere. The other one keeps everything as it is. */
    switchTo: (id: string): Promise<void> =>
      db.transaction(async (sql) => makeCurrent(sql, await mustRead(sql, id))),

    edit: (id: string, input: RunDetails): Promise<void> =>
      db.transaction(async (sql) => {
        const { kind, name } = parseRun(input);
        await mustRead(sql, id);
        await sql.run(
          'UPDATE playthroughs SET kind = ?, name = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          kind,
          name,
          now().toISOString(),
          id,
        );
      }),

    /**
     * Hides it and everything written in it. If it was the current one, `next` or the
     * newest of the others takes its place. The only one can't go.
     */
    remove: (id: string, next?: string): Promise<void> =>
      db.transaction(async (sql) => {
        const run = await mustRead(sql, id);
        const others = (await list(sql, run.gameId)).filter((other) => other.id !== id);
        const other = others.find((one) => one.id === next) ?? others.at(-1);
        if (!other) throw new ValidationError('This is the only playthrough, so it stays.');
        if (run.isCurrent) await makeCurrent(sql, other);
        await sql.run(
          'UPDATE playthroughs SET deleted_at = ?1, updated_at = ?1, version = version + 1 WHERE id = ?2',
          now().toISOString(),
          id,
        );
      }),

    /** Undoes `remove`. `current` puts it back in front as well. */
    restore: (id: string, current: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          'UPDATE playthroughs SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id = ?',
          now().toISOString(),
          id,
        );
        if (current) await makeCurrent(sql, await mustRead(sql, id));
      }),
  };
}

export type PlaythroughRepository = ReturnType<typeof createPlaythroughRepository>;
