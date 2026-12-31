/**
 * Makes a journal whole again after two devices were put together. Each change can be fine by itself
 * and still not fit the other: a note about a character that was deleted elsewhere, or two timers
 * that run at once. Every repair gives the same result on every device, or they would keep
 * correcting each other.
 */

import { pairs, pointers, type Table } from './backup-check';
import type { Sql } from './database';
import { tradeDrafts, runColumns } from './playthroughs';

type Guard = { type: string; name: string; sql: string };

/**
 * Takes away what would refuse a journal that isn't whole yet, and gives back what makes it again. An
 * index without a WHERE stays, because links between tables need those.
 */
export async function dropGuards(sql: Sql): Promise<() => Promise<void>> {
  const guards = await sql.all<Guard>(
    `SELECT type, name, sql FROM sqlite_master
     WHERE sql IS NOT NULL AND (type = 'trigger' OR (type = 'index' AND sql LIKE 'CREATE UNIQUE%' AND sql LIKE '%WHERE%'))`,
  );
  for (const { type, name } of guards) await sql.exec(`DROP ${type} "${name}"`);
  return async () => {
    for (const guard of guards) await sql.exec(guard.sql);
  };
}

const columns = runColumns.join(', ');

/** Puts what the game says about its open playthrough on that playthrough, which is how it travels. */
export async function unpackRuns(sql: Sql, gameIds: Iterable<string>): Promise<Map<string, string | null>> {
  const current = new Map<string, string | null>();
  for (const id of gameIds) {
    const run = await sql.first<{ id: string }>(
      'SELECT id FROM playthroughs WHERE game_id = ? AND is_current = 1 AND deleted_at IS NULL',
      id,
    );
    current.set(id, run?.id ?? null);
    if (!run) continue;
    await sql.run(
      `UPDATE playthroughs SET (${columns}) = (SELECT ${columns} FROM library_entries WHERE game_id = ?1), is_current = 0
       WHERE id = ?2`,
      id,
      run.id,
    );
    await sql.run(
      `UPDATE library_entries SET play_state = 'notStarted', wants_replay = 0, extra_minutes = 0,
         ${runColumns
           .filter((name) => !['play_state', 'wants_replay', 'extra_minutes'].includes(name))
           .map((name) => `${name} = NULL`)
           .join(', ')}
       WHERE game_id = ?`,
      id,
    );
  }
  return current;
}

/** The other way around. `before` is which playthrough was open on this device. */
export async function packRuns(
  sql: Sql,
  current: Map<string, string | null>,
  before: Map<string, string | null>,
): Promise<void> {
  for (const [gameId, wanted] of current) {
    const run = await sql.first<{ id: string }>(
      `SELECT id FROM playthroughs WHERE game_id = ? AND deleted_at IS NULL
       ORDER BY id IS ? DESC, created_at DESC, id LIMIT 1`,
      gameId,
      wanted,
    );
    if (!run) continue;
    // A rating given on one device before the other started to play is still on the game.
    const sets = runColumns.map((name) => {
      const usual =
        name === 'play_state'
          ? `'notStarted'`
          : ['wants_replay', 'extra_minutes'].includes(name)
            ? '0'
            : 'NULL';
      return `${name} = coalesce(nullif((SELECT ${name} FROM playthroughs WHERE id = ?1), ${usual}), ${name})`;
    });
    await sql.run(`UPDATE library_entries SET ${sets.join(', ')} WHERE game_id = ?2`, run.id, gameId);
    await sql.run('UPDATE playthroughs SET is_current = 1 WHERE id = ?', run.id);
    const from = before.get(gameId);
    if (from && from !== run.id) await tradeDrafts(sql, gameId, from, run.id);
  }
}

/** Something has to be there for these to mean anything. The rest only loses the link. */
const fallWithIt: readonly string[] = ['pins', 'not_here'];

type Broken = { table: string; rowid: number; fkid: number };

/** Lets go of what is gone, and takes along what can't be without it. `lose` hears of a row before it goes. */
async function mendLinks(sql: Sql, lose: (table: Table, rowid: number) => Promise<void>): Promise<void> {
  for (;;) {
    const broken = await sql.all<Broken>('PRAGMA foreign_key_check');
    if (broken.length === 0) return;
    const seen = new Set<string>();
    for (const { table, rowid, fkid } of broken) {
      if (seen.has(`${table}/${rowid}`)) continue;
      const links = await sql.all<{ id: number; from: string }>(`PRAGMA foreign_key_list(${table})`);
      const info = await sql.all<{ name: string; notnull: number }>(`PRAGMA table_info(${table})`);
      const loose = links
        .filter(({ id, from }) => id === fkid && from !== 'game_id')
        .map(({ from }) => from)
        .filter((from) => info.some(({ name, notnull }) => name === from && !notnull));
      if (loose.length && !fallWithIt.includes(table)) {
        await sql.run(
          `UPDATE ${table} SET ${loose.map((name) => `${name} = NULL`).join(', ')} WHERE rowid = ?`,
          rowid,
        );
        continue;
      }
      seen.add(`${table}/${rowid}`);
      await lose(table as Table, rowid);
      await sql.run(`DELETE FROM ${table} WHERE rowid = ?`, rowid);
    }
  }
}

/** A link into another game could show something there that was hidden here. */
async function dropLinksBetweenGames(
  sql: Sql,
  lose: (table: Table, rowid: number) => Promise<void>,
): Promise<void> {
  for (const [table, column, target] of pointers) {
    const info = await sql.all<{ name: string; notnull: number }>(`PRAGMA table_info(${table})`);
    const its = info.find(({ name }) => name === column);
    if (!its || !info.some(({ name }) => name === 'game_id')) continue;
    const rows = await sql.all<{ rowid: number }>(
      `SELECT one.rowid AS rowid FROM ${table} AS one JOIN ${target} AS other ON other.id = one.${column}
       WHERE other.game_id <> one.game_id`,
    );
    for (const { rowid } of rows) {
      if (its.notnull || fallWithIt.includes(table)) {
        await lose(table, rowid);
        await sql.run(`DELETE FROM ${table} WHERE rowid = ?`, rowid);
      } else await sql.run(`UPDATE ${table} SET ${column} = NULL WHERE rowid = ?`, rowid);
    }
  }
  for (const [table, [first, one], [second, other]] of pairs) {
    await sql.exec(`DELETE FROM ${table} WHERE rowid IN (
      SELECT pair.rowid FROM ${table} AS pair JOIN ${one} AS a ON a.id = pair.${first}
      JOIN ${other} AS b ON b.id = pair.${second} WHERE a.game_id <> b.game_id)`);
  }
}

/** Two places that were each put inside the other. The one with the first ID comes out. */
async function cutCircles(sql: Sql, table: 'places' | 'entries', column: string): Promise<void> {
  const rows = await sql.all<{ id: string; up: string }>(
    `SELECT id, ${column} AS up FROM ${table} WHERE ${column} IS NOT NULL`,
  );
  const above = new Map(rows.map(({ id, up }) => [id, up]));
  const done = new Set<string>();
  for (const { id } of rows) {
    const path: string[] = [];
    let at: string | undefined = id;
    while (at !== undefined && !done.has(at) && !path.includes(at)) {
      path.push(at);
      at = above.get(at);
    }
    if (at !== undefined && path.includes(at)) {
      const [first] = path.slice(path.indexOf(at)).sort();
      above.delete(first);
      await sql.run(`UPDATE ${table} SET ${column} = NULL WHERE id = ?`, first);
    }
    path.forEach((one) => done.add(one));
  }
}

/** What there can only be one of, although each device had its own. */
const onlyOne = `
  -- Whoever started a timer last is playing there now, so the other one stopped at that moment.
  UPDATE plays SET ended_at = (
    SELECT max(started_at) FROM plays WHERE ended_at IS NULL AND deleted_at IS NULL
  ) WHERE ended_at IS NULL AND deleted_at IS NULL AND id <> (
    SELECT id FROM plays WHERE ended_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC, id LIMIT 1
  );

  -- Two sessions of one game become the later one, with the time of both.
  CREATE TEMP TABLE open_twice AS
    SELECT id, first_value(id) OVER latest AS stays, first_value(started_at) OVER latest AS stays_at
    FROM sittings WHERE ended_at IS NULL WINDOW latest AS (PARTITION BY game_id ORDER BY started_at DESC, id);
  DELETE FROM open_twice WHERE id = stays;
  UPDATE plays SET sitting_id = (SELECT stays FROM open_twice WHERE id = plays.sitting_id)
    WHERE sitting_id IN (SELECT id FROM open_twice);
  UPDATE sittings SET ended_at = (SELECT stays_at FROM open_twice WHERE id = sittings.id)
    WHERE id IN (SELECT id FROM open_twice);
  DROP TABLE open_twice;

  DELETE FROM memberships WHERE left_at IS NULL AND EXISTS (
    SELECT 1 FROM memberships AS other WHERE other.left_at IS NULL AND other.group_id = memberships.group_id
      AND other.person_id = memberships.person_id
      AND (other.joined_at, other.id) < (memberships.joined_at, memberships.id)
  );

  -- One that was played counts for more than one from before the app.
  DELETE FROM finishes WHERE of_game IS NOT NULL AND EXISTS (
    SELECT 1 FROM finishes AS other WHERE other.of_game = finishes.of_game
      AND coalesce(other.of_run, '') = coalesce(finishes.of_run, '')
      AND (other.kind = 'before', other.finished_at, other.id) < (finishes.kind = 'before', finishes.finished_at, finishes.id)
  );

  UPDATE maps SET here = NULL WHERE here IS NOT NULL AND deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM maps AS other WHERE other.playthrough_id = maps.playthrough_id AND other.here IS NOT NULL
      AND other.deleted_at IS NULL AND (other.updated_at, other.id) > (maps.updated_at, maps.id)
  );

  UPDATE links SET is_main = 0 WHERE is_main = 1 AND deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM links AS other WHERE other.game_id = links.game_id AND other.is_main = 1
      AND other.playthrough_id IS links.playthrough_id AND other.deleted_at IS NULL
      AND (other.updated_at, other.id) > (links.updated_at, links.id)
  );
`;

/** One device can delete a copy of a game that the other just started to play. Without one, every note would go. */
const lostCopies = `
  INSERT INTO editions (id, game_id, created_at, updated_at)
    SELECT 'copy-' || id, id, created_at, created_at FROM games
    WHERE NOT EXISTS (SELECT 1 FROM editions WHERE game_id = games.id);
  UPDATE playthroughs SET edition_id = (
      SELECT id FROM editions WHERE game_id = playthroughs.game_id
      ORDER BY deleted_at IS NOT NULL, created_at, id LIMIT 1
    )
    WHERE edition_id NOT IN (SELECT id FROM editions) AND game_id IN (SELECT id FROM games);
`;

/**
 * Makes the journal whole again after two devices were put together. Each was right by itself, but together
 * a note can point at something the other one deleted. The order matters, since each step can leave
 * something for the next.
 */
export async function repairJournal(
  sql: Sql,
  lose: (table: Table, rowid: number) => Promise<void>,
): Promise<void> {
  await sql.exec(lostCopies);
  await mendLinks(sql, lose);
  await dropLinksBetweenGames(sql, lose);
  await cutCircles(sql, 'places', 'parent_id');
  await cutCircles(sql, 'entries', 'source_id');
  await cutCircles(sql, 'entries', 'parent_id');
  // A step has no steps of its own.
  await sql.exec(`UPDATE entries SET parent_id = NULL WHERE id IN (
    SELECT step.id FROM entries AS step JOIN entries AS list ON list.id = step.parent_id
    WHERE list.parent_id IS NOT NULL)`);
  await sql.exec(onlyOne);
  // What was hidden or used in a script can be gone by now.
  await mendLinks(sql, lose);
}
