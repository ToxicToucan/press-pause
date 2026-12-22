import { afterCount, checkCounter } from '@/domain/counter';
import {
  blankEntry,
  discoveryTypes,
  parseEntryDetails,
  type DiscoveryType,
  type Entry,
  type EntryDetails,
  type EntryKind,
  type Progress,
} from '@/domain/entry';
import { ValidationError } from '@/domain/errors';
import { placePath } from '@/domain/place';

import type { Database, Sql } from './database';
import { ensurePlaythrough, type RecordTools } from './games';
import { checkPeople } from './people';
import { readPlaces, resolvePlace } from './places';

type EntryRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  kind: string;
  text: string;
  original_text: string;
  details: string | null;
  place_id: string | null;
  discovery_type: string | null;
  needs_return: number;
  pinned: number;
  source_id: string | null;
  count: number | null;
  target: number | null;
  step: number;
  unit: string | null;
  auto_finish: number;
  finished_itself: number;
  done_at: string | null;
  created_at: string;
  updated_at: string;
};

const toEntry = (row: EntryRow): Entry => ({
  id: row.id,
  gameId: row.game_id,
  kind: row.kind === 'todo' || row.kind === 'discovery' ? row.kind : 'note',
  text: row.text,
  originalText: row.original_text,
  details: row.details,
  placeId: row.place_id,
  place: null,
  personIds: [],
  discoveryType:
    row.discovery_type && row.discovery_type in discoveryTypes ? (row.discovery_type as DiscoveryType) : null,
  needsReturn: row.needs_return === 1,
  pinned: row.pinned === 1,
  counter: {
    count: row.count,
    target: row.target,
    step: row.step,
    unit: row.unit,
    autoFinish: row.auto_finish === 1,
  },
  finishedItself: row.finished_itself === 1,
  sourceId: row.source_id,
  doneAt: row.done_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type NewEntry = Partial<EntryDetails> & {
  gameId: string;
  kind: EntryKind;
  text: string;
  sourceId?: string;
};

/** Only the current playthrough, so a replay never shows what an earlier one found. */
const selectEntries = `
  SELECT entries.* FROM entries
  JOIN games ON games.id = entries.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = entries.playthrough_id AND playthroughs.is_current = 1
  WHERE entries.deleted_at IS NULL`;

/** Adds the names of places and the people, leaving out any that were deleted. */
async function withLinks(sql: Sql, gameId: string, rows: EntryRow[]): Promise<Entry[]> {
  const places = await readPlaces(sql, gameId);
  const links = await sql.all<{ entry_id: string; person_id: string }>(
    `SELECT entry_people.* FROM entry_people
     JOIN people ON people.id = entry_people.person_id AND people.deleted_at IS NULL
     WHERE people.game_id = ? ORDER BY people.name COLLATE NOCASE, people.id`,
    gameId,
  );
  return rows.map((row) => {
    const place = placePath(row.place_id, places);
    return {
      ...toEntry(row),
      place,
      placeId: place && row.place_id,
      personIds: links.filter((link) => link.entry_id === row.id).map((link) => link.person_id),
    };
  });
}

export function createEntryRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const read = async (sql: Sql, id: string): Promise<Entry | null> => {
    const row = await sql.first<EntryRow>(`${selectEntries} AND entries.id = ?`, id);
    return row && (await withLinks(sql, row.game_id, [row]))[0];
  };

  const mustRead = async (sql: Sql, id: string): Promise<Entry> => {
    const entry = await read(sql, id);
    if (!entry) throw new Error('This entry is no longer in the journal.');
    return entry;
  };

  async function savePeople(sql: Sql, gameId: string, id: string, personIds: string[]) {
    await checkPeople(sql, gameId, personIds);
    // Someone who was deleted keeps the link, so restoring them brings it back.
    await sql.run(
      `DELETE FROM entry_people WHERE entry_id = ?
       AND person_id IN (SELECT id FROM people WHERE deleted_at IS NULL)`,
      id,
    );
    for (const personId of new Set(personIds)) {
      await sql.run('INSERT INTO entry_people (entry_id, person_id) VALUES (?, ?)', id, personId);
    }
  }

  const saveProgress = (sql: Sql, id: string, { counter, doneAt, finishedItself }: Progress) =>
    sql.run(
      `UPDATE entries SET count = ?, target = ?, step = ?, unit = ?, auto_finish = ?, done_at = ?,
         finished_itself = ?, updated_at = ?, version = version + 1
       WHERE id = ?`,
      counter.count,
      counter.target,
      counter.step,
      counter.unit,
      Number(counter.autoFinish),
      doneAt,
      Number(finishedItself),
      now().toISOString(),
      id,
    );

  /** Finishes or reopens it when the new count calls for that. */
  function progressAfter(entry: Progress, counter: Entry['counter']): Progress {
    const next = checkCounter(counter);
    const state = afterCount(next, { done: Boolean(entry.doneAt), finishedItself: entry.finishedItself });
    return {
      counter: next,
      doneAt: state.done ? (entry.doneAt ?? now().toISOString()) : null,
      finishedItself: state.finishedItself,
    };
  }

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    list: (gameId: string): Promise<Entry[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<EntryRow>(
          `${selectEntries} AND entries.game_id = ? ORDER BY entries.created_at DESC, entries.id`,
          gameId,
        );
        return withLinks(sql, gameId, rows);
      }),

    find: (id: string): Promise<Entry | null> => db.read((sql) => read(sql, id)),

    /** The first entry of a game also starts its playthrough. Both save together. */
    add(input: NewEntry): Promise<Entry> {
      return db.transaction(async (sql) => {
        const { gameId, kind } = input;
        const details = parseEntryDetails({ ...blankEntry, ...input });
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        if (input.sourceId && (await mustRead(sql, input.sourceId)).gameId !== gameId) {
          throw new Error('A to-do can only come from the same game.');
        }
        const placeId = await resolvePlace(sql, tools, { gameId, playthroughId: playthrough.id }, details);
        const at = now().toISOString();
        const id = newId();
        await sql.run(
          `INSERT INTO entries
             (id, game_id, playthrough_id, kind, text, original_text, details, place, place_id, discovery_type,
              needs_return, pinned, source_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          kind,
          details.text,
          details.text,
          details.details,
          details.place,
          placeId,
          details.discoveryType,
          Number(details.needsReturn),
          Number(details.pinned),
          input.sourceId ?? null,
          at,
          at,
        );
        await savePeople(sql, gameId, id, details.personIds);
        if (kind === 'todo' && details.counter.count !== null) {
          const blank = { counter: blankEntry.counter, doneAt: null, finishedItself: false };
          await saveProgress(sql, id, progressAfter(blank, details.counter));
        }
        return mustRead(sql, id);
      });
    },

    edit(id: string, input: EntryDetails): Promise<Entry> {
      return db.transaction(async (sql) => {
        const next = parseEntryDetails(input);
        const entry = await mustRead(sql, id);
        const { gameId } = entry;
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const placeId = await resolvePlace(sql, tools, { gameId, playthroughId: playthrough.id }, next);
        await sql.run(
          `UPDATE entries SET text = ?, details = ?, place = ?, place_id = ?, discovery_type = ?,
             needs_return = ?, pinned = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          next.text,
          next.details,
          next.place,
          placeId,
          next.discoveryType,
          Number(next.needsReturn),
          Number(next.pinned),
          now().toISOString(),
          id,
        );
        await savePeople(sql, gameId, id, next.personIds);
        if (entry.kind === 'todo') await saveProgress(sql, id, progressAfter(entry, next.counter));
        return mustRead(sql, id);
      });
    },

    setDone: (id: string, done: boolean): Promise<Entry> =>
      db.transaction(async (sql) => {
        const { counter } = await mustRead(sql, id);
        // The player decided this one, so a later count won't undo it.
        await saveProgress(sql, id, {
          counter,
          doneAt: done ? now().toISOString() : null,
          finishedItself: false,
        });
        return mustRead(sql, id);
      }),

    /** Adds to the count, never below 0. Fast taps all count, because each one reads the latest. */
    addToCount: (id: string, amount: number): Promise<{ before: Progress; after: Entry }> =>
      db.transaction(async (sql) => {
        const before = await mustRead(sql, id);
        const { count } = before.counter;
        if (count === null) throw new ValidationError('This isn’t a counter.');
        const counter = { ...before.counter, count: Math.max(0, count + amount) };
        await saveProgress(sql, id, progressAfter(before, counter));
        return { before, after: await mustRead(sql, id) };
      }),

    /** Puts count, target and completion back together, for undo. */
    putBack: (id: string, before: Progress): Promise<void> =>
      db.transaction((sql) => saveProgress(sql, id, before)),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type EntryRepository = ReturnType<typeof createEntryRepository>;
