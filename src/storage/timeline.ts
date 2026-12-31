/** Gathers everything in a game that has a day, for its timeline. */

import { toTimeline, type LooseTime, type TimelineChange, type TimelineDay } from '@/domain/games/timeline';
import { today } from '@/domain/basics/dates';

import type { Database, Sql } from './database';
import { currentRunOf } from './run-sql';
import type { Journal } from './journal';

type Stretch = { sittingId: string; at: string; minutes: number; isNoted: number };

/**
 * Time that isn't on a session with words, for each session and day. One that stayed open for a week
 * was played on several days.
 */
async function readLoose(sql: Sql, gameId: string): Promise<LooseTime[]> {
  const stretches = await sql.all<Stretch>(
    `SELECT coalesce(plays.sitting_id, plays.id) AS sittingId, plays.started_at AS at,
       (julianday(plays.ended_at) - julianday(plays.started_at)) * 1440 AS minutes,
       sittings.session_id IS NOT NULL AS isNoted
     FROM plays LEFT JOIN sittings ON sittings.id = plays.sitting_id
     WHERE plays.game_id = ?1 AND plays.session_id IS NULL AND plays.deleted_at IS NULL
       AND plays.ended_at IS NOT NULL AND plays.playthrough_id = ${currentRunOf('?1')}
     ORDER BY plays.started_at, plays.id`,
    gameId,
  );
  const times = new Map<string, LooseTime & { minutes: number }>();
  for (const { sittingId, at, minutes, isNoted } of stretches) {
    const id = `${sittingId}/${today(new Date(at))}`;
    const known = times.get(id);
    // A rounding error of the calendar must not turn 45 minutes into 44.
    if (known) known.minutes += minutes;
    else times.set(id, { id, at, minutes: minutes + 0.001, isNoted: isNoted === 1 });
  }
  // With the timer turned off, a session has nothing but its start.
  const untimed = await sql.all<{ id: string; at: string }>(
    `SELECT id, started_at AS at FROM sittings
     WHERE game_id = ?1 AND ended_at IS NOT NULL AND session_id IS NULL
       AND playthrough_id = ${currentRunOf('?1')}
       AND NOT EXISTS (SELECT 1 FROM plays WHERE plays.sitting_id = sittings.id)
     ORDER BY started_at, id`,
    gameId,
  );
  return [...times.values(), ...untimed.map((one) => ({ ...one, minutes: null, isNoted: false }))];
}

/** What only the timeline of a game asks for, in the playthrough that is open. */
export function createTimelineRepository(db: Database) {
  return {
    read: (gameId: string): Promise<{ changes: TimelineChange[]; loose: LooseTime[] }> =>
      db.read(async (sql) => ({
        changes: await sql.all<TimelineChange>(
          `SELECT was, state, source, changed_at AS at, filled_day AS filledDay FROM state_changes
           WHERE game_id = ?1 AND (playthrough_id IS NULL OR playthrough_id = ${currentRunOf('?1')})
           ORDER BY changed_at, rowid`,
          gameId,
        ),
        loose: await readLoose(sql, gameId),
      })),
  };
}

export type TimelineRepository = ReturnType<typeof createTimelineRepository>;

/**
 * Everything that happened in a game. It only asks for what a screen may show, so nothing hidden can
 * be in it. Null when the game is gone.
 */
export async function timelineOf(journal: Journal, gameId: string): Promise<TimelineDay[] | null> {
  const game = await journal.games.find(gameId);
  if (!game) return null;
  const [
    runs,
    entries,
    sessions,
    people,
    places,
    photos,
    maps,
    achievements,
    events,
    thoughts,
    ownTabs,
    { changes, loose },
  ] = await Promise.all([
    journal.playthroughs.list(gameId),
    journal.entries.list(gameId),
    journal.sessions.list(gameId),
    journal.people.list(gameId),
    journal.places.list(gameId),
    journal.photos.list(gameId),
    journal.maps.list(gameId),
    journal.achievements.list(gameId),
    journal.events.list(gameId),
    journal.reviews.list(gameId),
    journal.ownTabs.list(gameId),
    journal.timeline.read(gameId),
  ]);
  return toTimeline({
    ...{ game, runs, entries, sessions, people, places, photos, maps, achievements, thoughts, ownTabs },
    ...{ events, changes, loose },
  });
}
