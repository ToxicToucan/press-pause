/** Events the player puts on a timeline: listing, saving, putting them in order and deleting them. */

import { ValidationError } from '@/domain/basics/errors';
import { parseEvent, type EventDetails, type GameEvent } from '@/domain/journal/event';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';

type EventRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  title: string;
  icon: string;
  notes: string | null;
  day: string | null;
  story_date: string | null;
  created_at: string;
  updated_at: string;
};

/** Only the current playthrough's. Another run has events of its own. */
const selectEvents = `
  SELECT events.* FROM events
  JOIN games ON games.id = events.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = events.playthrough_id AND playthroughs.is_current = 1
  WHERE events.deleted_at IS NULL`;
const inOrder = 'ORDER BY events.position, events.created_at, events.id';

/** From a row of the database to an event. */
const toEvent = (row: EventRow): GameEvent => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  title: row.title,
  icon: row.icon,
  notes: row.notes,
  day: row.day,
  storyDate: row.story_date,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Everything the app can do with events. */
export function createEventRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const mustRead = async (sql: Sql, id: string): Promise<EventRow> => {
    const row = await sql.first<EventRow>(`${selectEvents} AND events.id = ?`, id);
    if (!row) throw new ValidationError('This event is no longer here.');
    return row;
  };

  /** The story of a game, first to last, by ID. */
  const readStory = async (sql: Sql, gameId: string): Promise<string[]> =>
    (
      await sql.all<{ id: string }>(
        `${selectEvents} AND events.game_id = ? AND events.day IS NULL ${inOrder}`,
        gameId,
      )
    ).map(({ id }) => id);

  /** Only touches those that stand somewhere else now. */
  const saveOrder = async (sql: Sql, ids: string[]) => {
    for (const [index, id] of ids.entries()) {
      await sql.run(
        `UPDATE events SET position = ?1, updated_at = ?2, version = version + 1
         WHERE id = ?3 AND position <> ?1`,
        index + 1,
        now().toISOString(),
        id,
      );
    }
  };

  /** Puts one at a place in the story, counted without itself. */
  const putAt = async (sql: Sql, gameId: string, id: string, at: number) => {
    const others = (await readStory(sql, gameId)).filter((other) => other !== id);
    await saveOrder(sql, [...others.slice(0, at), id, ...others.slice(at)]);
  };

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE events SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Every one of this playthrough. Those in the story are in the player's order. */
    list: (gameId: string): Promise<GameEvent[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const rows = await sql.all<EventRow>(`${selectEvents} AND events.game_id = ? ${inOrder}`, gameId);
        return rows.map((row) => hider('event', toEvent(row)));
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (id: string): Promise<GameEvent | null> =>
      db.read(async (sql) => {
        const row = await sql.first<EventRow>(`${selectEvents} AND events.id = ?`, id);
        return row && toEvent(row);
      }),

    /** `at` is the place in the story, 0 for the first. Without it a new one goes last. */
    add: (gameId: string, input: EventDetails, at = Infinity): Promise<string> =>
      db.transaction(async (sql) => {
        const { title, icon, notes, day, storyDate } = parseEvent(input);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const id = newId();
        const stamp = now().toISOString();
        await sql.run(
          `INSERT INTO events
             (id, game_id, playthrough_id, title, icon, notes, day, story_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          title,
          icon,
          notes,
          day,
          storyDate,
          stamp,
          stamp,
        );
        if (day === null) await putAt(sql, gameId, id, at);
        return id;
      }),

    /** Without `at` it stays where it is in the story. */
    edit: (id: string, input: EventDetails, at?: number): Promise<void> =>
      db.transaction(async (sql) => {
        const { title, icon, notes, day, storyDate } = parseEvent(input);
        const before = await mustRead(sql, id);
        await sql.run(
          `UPDATE events SET title = ?, icon = ?, notes = ?, day = ?, story_date = ?,
             updated_at = ?, version = version + 1 WHERE id = ?`,
          title,
          icon,
          notes,
          day,
          storyDate,
          now().toISOString(),
          id,
        );
        const isNew = before.day !== null;
        if (day === null && (at !== undefined || isNew)) await putAt(sql, before.game_id, id, at ?? Infinity);
      }),

    /** The order of the story. One that isn't named goes last. */
    order: (gameId: string, ids: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const story = await readStory(sql, gameId);
        const known = ids.filter((id) => story.includes(id));
        await saveOrder(sql, [...known, ...story.filter((id) => !known.includes(id))]);
      }),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type EventRepository = ReturnType<typeof createEventRepository>;
