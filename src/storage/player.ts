/** What the pixel player's level and badges are counted from. */

import { badges, toLook, type BadgeFacts, type Finished, type PlayerRecord } from '@/domain/app/player';

import type { Database, Sql } from './database';
import type { RecordTools } from './record-tools';

/** How many finished things count for the level: those during play, and those brought in from before. */
const readFinished = async (sql: Sql): Promise<Finished> => {
  const row = await sql.first<{ played: number; before: number }>(
    `SELECT count(*) FILTER (WHERE kind = 'played') AS played,
       count(*) FILTER (WHERE kind = 'before') AS before FROM finishes`,
  );
  return row ?? { played: 0, before: 0 };
};

const readEarned = async (sql: Sql) =>
  (await sql.all<{ id: string }>('SELECT id FROM badges')).map(({ id }) => id);

/** Games in the library. What happens in the sample game is made up. */
const mine = `(SELECT id FROM games WHERE deleted_at IS NULL
  AND id NOT IN (SELECT value FROM settings WHERE key = 'sampleGame'))`;

/** Counts what the badges ask for, in one query. */
const readFacts = async (sql: Sql): Promise<BadgeFacts> => {
  const facts = await sql.first<BadgeFacts>(
    `SELECT
       (SELECT count(*) FROM finishes) AS finished,
       (SELECT count(*) FROM state_changes AS done WHERE state = 'beaten' AND game_id IN ${mine} AND EXISTS (
          SELECT 1 FROM state_changes AS held WHERE held.game_id = done.game_id
            AND held.playthrough_id IS done.playthrough_id AND held.state = 'onHold'
            AND held.changed_at <= done.changed_at)) AS fromHold,
       (SELECT count(*) FROM (
          SELECT 1 FROM finishes WHERE of_game IS NOT NULL GROUP BY of_game HAVING count(*) > 1)) AS twice,
       (SELECT count(DISTINCT genre) FROM games
          WHERE id IN (SELECT of_game FROM finishes) AND id IN ${mine}) AS genres,
       (SELECT coalesce(max(julianday(start) - julianday(last)), 0) FROM (
          SELECT start, lag(finish) OVER (PARTITION BY game_id ORDER BY start) AS last FROM (
            SELECT game_id, started_at AS start, coalesce(ended_at, started_at) AS finish FROM plays
              WHERE deleted_at IS NULL
            UNION ALL
            SELECT game_id, started_at, coalesce(ended_at, started_at) FROM sittings
          ) WHERE game_id IN ${mine})) AS daysAway,
       (SELECT count(*) FROM maps
          WHERE drawing IS NOT NULL AND deleted_at IS NULL AND game_id IN ${mine}) AS drawnMaps,
       (SELECT count(*) FROM entries WHERE discovery_type = 'mystery' AND done_at IS NOT NULL
          AND deleted_at IS NULL AND game_id IN ${mine}) AS solved,
       (SELECT count(*) FROM people
          WHERE kind <> 'group' AND deleted_at IS NULL AND game_id IN ${mine}) AS characters,
       (SELECT count(*) FROM library_entries WHERE score IS NOT NULL AND game_id IN ${mine}) AS rated`,
  );
  if (!facts) throw new Error('The badges have nothing to go by.');
  return facts;
};

/** The player's level, badges and looks. */
export function createPlayerRepository(db: Database, { now }: Pick<RecordTools, 'now'>) {
  const findNew = async (sql: Sql) => {
    const earned = new Set(await readEarned(sql));
    if (badges.every(({ id }) => earned.has(id))) return [];
    const facts = await readFacts(sql);
    return badges.filter(({ id, isEarned }) => !earned.has(id) && isEarned(facts)).map(({ id }) => id);
  };

  return {
    /** Has the badges that were earned and not saved yet too. */
    read: (): Promise<PlayerRecord> =>
      db.read(async (sql) => {
        const look = await sql.first<{ value: string }>(
          "SELECT value FROM settings WHERE key = 'playerLook'",
        );
        return {
          finished: await readFinished(sql),
          look: toLook(look?.value ?? null),
          earned: [...(await readEarned(sql)), ...(await findNew(sql))],
        };
      }),

    finished: (): Promise<Finished> => db.read(readFinished),

    /** Saves what was earned, so that deleting something later never takes a badge away. */
    keepBadges: async (): Promise<void> => {
      if ((await db.read(findNew)).length === 0) return;
      await db.transaction(async (sql) => {
        for (const id of await findNew(sql)) {
          await sql.run(
            'INSERT OR IGNORE INTO badges (id, earned_at) VALUES (?, ?)',
            id,
            now().toISOString(),
          );
        }
      });
    },
  };
}

export type PlayerRepository = ReturnType<typeof createPlayerRepository>;
