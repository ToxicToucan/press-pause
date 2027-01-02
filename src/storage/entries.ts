/**
 * Notes and to-dos, which are all rows of one table, `entries`. This is where a note is saved,
 * changed, ticked off, filed somewhere else and read back with everything it is linked to. A good
 * file to read first in this folder.
 */

import {
  afterCount,
  checkCounter,
  crossed,
  type Reminder,
  type ReminderDetails,
} from '@/domain/journal/counter';
import {
  blankEntry,
  checklistOf,
  parseEntryDetails,
  type Entry,
  type EntryDetails,
  type Progress,
} from '@/domain/journal/entry';
import { discoveryTypes, type DiscoveryType, type EntryKind } from '@/domain/journal/entry-kinds';
import type { Filing } from '@/domain/journal/note-categories';
import { toClues, toStage } from '@/domain/journal/clues';
import type { LinkDetails } from '@/domain/journal/link';
import type { ReadingPlace } from '@/domain/journal/reading-place';
import { wholeGame } from '@/domain/pictures/photo';
import { GoneError, ValidationError } from '@/domain/basics/errors';
import { titleOf } from '@/domain/writing/markdown';
import { readList } from '@/domain/world/person';
import { placePath } from '@/domain/world/place';
import type { Photo } from '@/domain/pictures/picture';

import type { Database, Sql } from './database';
import { retireDraft } from './drafts';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { currentRunOf } from './run-sql';
import type { TakeBack } from './many-games';
import { readHider, saveHidden } from './hidden';
import { checkOwnTab } from './own-tabs';
import { checkPeople } from './people';
import { insertLink } from './links';
import { insertPhoto } from './photos';
import { readPlaces, readPlacesOf, resolvePlace } from './places';
import { followRename } from './text-links';

type EntryRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  kind: string;
  text: string;
  original_text: string;
  aliases: string;
  details: string | null;
  place_id: string | null;
  discovery_type: string | null;
  tab_id: string | null;
  needs_return: number;
  stage: string | null;
  needs: string | null;
  clues: string;
  solution: string | null;
  pinned: number;
  source_id: string | null;
  parent_id: string | null;
  optional: number;
  position: number;
  goal_at: string | null;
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

type ReminderRow = {
  id: string;
  entry_id: string;
  at_count: number;
  text: string | null;
  reached_at: string | null;
  todo_id: string | null;
};

/** From a row of the database to a reminder. */
const toReminder = (row: ReminderRow): Reminder => ({
  id: row.id,
  at: row.at_count,
  text: row.text,
  reachedAt: row.reached_at,
});

/**
 * A row as the rest of the app knows it. The empty lists come from other tables and are filled in
 * after.
 */
// Rows only know numbers and text. So 1 becomes true, and a word that this version doesn't know becomes the
// usual one, which keeps a journal from a newer version readable.
const toEntry = (row: EntryRow): Entry => ({
  id: row.id,
  gameId: row.game_id,
  kind: row.kind === 'todo' || row.kind === 'discovery' ? row.kind : 'note',
  text: row.text,
  originalText: row.original_text,
  aliases: readList(row.aliases),
  details: row.details,
  placeId: row.place_id,
  place: null,
  otherPlaceIds: [],
  discoveryIds: [],
  personIds: [],
  discoveryType:
    row.discovery_type && row.discovery_type in discoveryTypes ? (row.discovery_type as DiscoveryType) : null,
  tabId: row.tab_id,
  needsReturn: row.needs_return === 1,
  stage: toStage(row.stage),
  needs: row.needs,
  clues: toClues(row.clues),
  solution: row.solution,
  pinned: row.pinned === 1,
  counter: {
    count: row.count,
    target: row.target,
    step: row.step,
    unit: row.unit,
    autoFinish: row.auto_finish === 1,
  },
  finishedItself: row.finished_itself === 1,
  reminders: [],
  steps: [],
  hidden: [],
  parentId: row.parent_id,
  optional: row.optional === 1,
  position: row.position,
  // One that was filed as a note keeps the day, for Undo, and isn't a goal meanwhile.
  goalAt: row.kind === 'todo' ? row.goal_at : null,
  sourceId: row.source_id,
  doneAt: row.done_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Stage, needs, clues and solution, in the order both queries use. Only a discovery has them. */
const discoveryParts = (kind: EntryKind, { stage, needs, clues, solution }: EntryDetails) =>
  kind === 'discovery' ? [stage, needs, JSON.stringify(clues), solution] : [null, null, '[]', null];

/** What the player wants to get done: to-dos they already have, and new ones. */
export type Goals = { picked: string[]; added: string[] };

type NewEntry = Partial<EntryDetails> & {
  gameId: string;
  kind: EntryKind;
  text: string;
  sourceId?: string;
  /** Pictures that were added before it was saved. */
  photos?: Photo[];
  /** The page of a guide it was made from. */
  from?: { link: LinkDetails; place: ReadingPlace };
};

/** Only the current playthrough, so a replay never shows what an earlier one found. */
const selectEntries = `
  SELECT entries.* FROM entries
  JOIN games ON games.id = entries.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = entries.playthrough_id AND playthroughs.is_current = 1
  WHERE entries.deleted_at IS NULL AND NOT EXISTS (
    SELECT 1 FROM entries AS list WHERE list.id = entries.parent_id AND list.deleted_at IS NOT NULL
  )`;

/** For screens. A step goes along when its checklist hides the steps. */
async function withoutHidden(sql: Sql, entries: Entry[], gameId?: string): Promise<Entry[]> {
  const hider = await readHider(sql, gameId);
  const locked = (id: string) => hider.hides('entry', id, 'steps');
  return entries
    .filter(({ parentId }) => !parentId || !locked(parentId))
    .map((entry) => {
      const shown = hider('entry', entry);
      // A step can be hidden by itself. Its checklist then counts as having hidden steps.
      const lockedStep = ({ id }: { id: string }) => hider.hides('entry', id, 'text');
      if (!shown.steps.some(lockedStep)) return shown;
      return {
        ...shown,
        hidden: [...shown.hidden, 'steps'],
        steps: shown.steps.map((step) =>
          lockedStep(step)
            ? { ...step, text: hider('entry', { ...entry, ...step, kind: 'todo' }).text }
            : step,
        ),
      };
    });
}

/** Looking through every link for every entry gets slow in a long journal. */
function groupBy<T>(rows: T[], idOf: (row: T) => string | null): (id: string) => T[] {
  const groups = new Map<string | null, T[]>();
  for (const row of rows) {
    const group = groups.get(idOf(row));
    if (group) group.push(row);
    else groups.set(idOf(row), [row]);
  }
  return (id) => groups.get(id) ?? [];
}

/** Adds the names of places and the people, leaving out any that were deleted. */
async function withLinks(sql: Sql, rows: EntryRow[]): Promise<Entry[]> {
  if (rows.length === 0) return [];
  // One read for each kind of link, however many games there are.
  const games = [...new Set(rows.map((row) => row.game_id))];
  const these = JSON.stringify(games);
  const hider = await readHider(sql, games.length === 1 ? games[0] : undefined);
  const places = (await readPlacesOf(sql, games)).map((place) => hider('place', place));
  // Each read gets the list of games as one JSON text, because SQLite allows only so many question marks.
  const links = await sql.all<{ entry_id: string; person_id: string }>(
    `SELECT entry_people.* FROM entry_people
     JOIN people ON people.id = entry_people.person_id AND people.deleted_at IS NULL
     WHERE people.game_id IN (SELECT value FROM json_each(?)) ORDER BY people.name COLLATE NOCASE, people.id`,
    these,
  );
  const others = await sql.all<{ entry_id: string; place_id: string }>(
    `SELECT entry_places.* FROM entry_places
     JOIN places ON places.id = entry_places.place_id AND places.deleted_at IS NULL
     WHERE places.game_id IN (SELECT value FROM json_each(?)) ORDER BY places.created_at, places.id`,
    these,
  );
  const discoveries = await sql.all<{ entry_id: string; discovery_id: string }>(
    `SELECT entry_discoveries.* FROM entry_discoveries
     JOIN entries ON entries.id = entry_discoveries.discovery_id AND entries.deleted_at IS NULL
     WHERE entries.game_id IN (SELECT value FROM json_each(?)) ORDER BY entries.created_at, entries.id`,
    these,
  );
  const tabs = await sql.all<{ id: string }>(
    'SELECT id FROM own_tabs WHERE game_id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL',
    these,
  );
  const steps = await sql.all<EntryRow>(
    `SELECT * FROM entries WHERE game_id IN (SELECT value FROM json_each(?)) AND parent_id IS NOT NULL AND deleted_at IS NULL
     ORDER BY position, created_at, id`,
    these,
  );
  const reminders = await sql.all<ReminderRow>(
    `SELECT reminders.* FROM reminders JOIN entries ON entries.id = reminders.entry_id
     WHERE entries.game_id IN (SELECT value FROM json_each(?)) AND reminders.deleted_at IS NULL ORDER BY at_count, reminders.id`,
    these,
  );
  // Everything is put in piles by its note first. Searching the whole list again for every note would get
  // slow in a long journal.
  const placesOf = groupBy(places, (place) => place.gameId);
  const tabIds = new Set(tabs.map(({ id }) => id));
  const linksOf = groupBy(links, (link) => link.entry_id);
  const othersOf = groupBy(others, (link) => link.entry_id);
  const discoveriesOf = groupBy(discoveries, (link) => link.entry_id);
  const stepsOf = groupBy(steps, (step) => step.parent_id);
  const remindersOf = groupBy(reminders, (reminder) => reminder.entry_id);
  return rows.map((row) => {
    const place = placePath(row.place_id, placesOf(row.game_id));
    return {
      ...toEntry(row),
      place,
      placeId: place && row.place_id,
      tabId: row.tab_id && tabIds.has(row.tab_id) ? row.tab_id : null,
      otherPlaceIds: othersOf(row.id).map((link) => link.place_id),
      discoveryIds: discoveriesOf(row.id).map((link) => link.discovery_id),
      steps: stepsOf(row.id).map((step) => ({
        id: step.id,
        text: step.text,
        optional: step.optional === 1,
        doneAt: step.done_at,
      })),
      reminders: remindersOf(row.id).map(toReminder),
      personIds: linksOf(row.id).map((link) => link.person_id),
    };
  });
}

/**
 * Everything the app can do with notes and to-dos. All files in this folder follow this shape:
 * private helpers first, which take the `sql` of an open transaction, and then the object with what
 * screens may call.
 */
export function createEntryRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const read = async (sql: Sql, id: string): Promise<Entry | null> => {
    const row = await sql.first<EntryRow>(`${selectEntries} AND entries.id = ?`, id);
    return row && (await withLinks(sql, [row]))[0];
  };

  const mustRead = async (sql: Sql, id: string): Promise<Entry> => {
    const entry = await read(sql, id);
    if (!entry) throw new GoneError('note or to-do');
    return entry;
  };

  /** What a save gives back to the screen that asked for it. */
  const mustShow = async (sql: Sql, id: string): Promise<Entry> => {
    const entry = await mustRead(sql, id);
    return (await readHider(sql, entry.gameId))('entry', entry);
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

  /** What was deleted keeps its link here too. */
  async function saveLinks(
    sql: Sql,
    { id, gameId, kind }: Pick<Entry, 'id' | 'gameId' | 'kind'>,
    { otherPlaceIds, discoveryIds }: Pick<EntryDetails, 'otherPlaceIds' | 'discoveryIds'>,
  ) {
    const places = new Set((await readPlaces(sql, gameId)).map((place) => place.id));
    if (!otherPlaceIds.every((placeId) => places.has(placeId))) {
      throw new ValidationError('A place picked here is no longer in this game.');
    }
    await sql.run(
      `DELETE FROM entry_places WHERE entry_id = ?
       AND place_id IN (SELECT id FROM places WHERE deleted_at IS NULL)`,
      id,
    );
    for (const placeId of new Set(otherPlaceIds)) {
      await sql.run('INSERT INTO entry_places (entry_id, place_id) VALUES (?, ?)', id, placeId);
    }
    await sql.run(
      `DELETE FROM entry_discoveries WHERE entry_id = ?
       AND EXISTS (SELECT 1 FROM entries WHERE id = discovery_id AND deleted_at IS NULL)`,
      id,
    );
    for (const discoveryId of kind === 'note' ? [] : new Set(discoveryIds)) {
      const found = await read(sql, discoveryId);
      if (!found || found.kind === 'todo' || found.gameId !== gameId || found.id === id) {
        throw new ValidationError('A note picked here is no longer in this game.');
      }
      await sql.run('INSERT INTO entry_discoveries (entry_id, discovery_id) VALUES (?, ?)', id, discoveryId);
    }
  }

  /** Saves a count and whether the entry is done. */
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

  /** How many the player has of something. Nothing finishes with it, unlike a to-do that counts. */
  const saveAmount = (sql: Sql, id: string, amount: number | null) =>
    sql.run(
      `UPDATE entries SET count = ?, target = NULL, step = 1, unit = NULL, auto_finish = 0, updated_at = ?,
         version = version + 1 WHERE id = ?`,
      checkCounter({ ...blankEntry.counter, count: amount }).count,
      now().toISOString(),
      id,
    );

  type Owner = { id: string; gameId: string; playthroughId: string };

  /** Writes one to-do that the app adds by itself: a step, or what a reminder calls for. */
  async function insertTodo(
    sql: Sql,
    { gameId, playthroughId }: Omit<Owner, 'id'>,
    todo: {
      text: string;
      placeId?: string | null;
      pinned?: boolean;
      sourceId?: string;
      parentId?: string;
      position?: number;
      optional?: boolean;
    },
  ): Promise<string> {
    const id = newId();
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO entries (id, game_id, playthrough_id, kind, text, original_text, place_id, pinned,
         source_id, parent_id, position, optional, created_at, updated_at)
       VALUES (?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      gameId,
      playthroughId,
      todo.text,
      todo.text,
      todo.placeId ?? null,
      Number(todo.pinned ?? false),
      todo.sourceId ?? null,
      todo.parentId ?? null,
      todo.position ?? 0,
      Number(todo.optional ?? false),
      at,
      at,
    );
    return id;
  }

  /** Makes the steps match the list. One that was taken out is deleted like any other to-do. */
  async function saveSteps(sql: Sql, owner: Owner, before: Entry['steps'], after: EntryDetails['steps']) {
    const at = now().toISOString();
    const kept = new Set(after.map(({ id }) => id));
    for (const { id } of before.filter((step) => !kept.has(step.id))) {
      await sql.run(
        'UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        at,
        at,
        id,
      );
    }
    for (const [position, { id, text, optional }] of after.entries()) {
      if (id && before.some((step) => step.id === id)) {
        await sql.run(
          `UPDATE entries SET text = ?1, position = ?2, optional = ?3, updated_at = ?4, version = version + 1
           WHERE id = ?5 AND (text <> ?1 OR position <> ?2 OR optional <> ?3)`,
          text,
          position,
          Number(optional),
          at,
          id,
        );
      } else {
        await insertTodo(sql, owner, { text, position, optional, parentId: owner.id });
      }
    }
  }

  /** Makes the reminders of an entry the ones on the form: those that are gone, changed and new. */
  async function saveReminders(
    sql: Sql,
    entryId: string,
    before: Reminder[],
    after: ReminderDetails[],
    /** One that is already behind the count has nothing left to say. */
    count: number,
  ) {
    const at = now().toISOString();
    for (const old of before) {
      const next = after.find(({ id }) => id === old.id);
      if (!next) {
        await sql.run('UPDATE reminders SET deleted_at = ?, updated_at = ? WHERE id = ?', at, at, old.id);
      } else if (next.at !== old.at || next.text !== old.text || next.again) {
        // Moving it sets it again. Its earlier to-do stays.
        const reachedAt = next.again
          ? null
          : next.at === old.at
            ? old.reachedAt
            : next.at <= count
              ? at
              : null;
        await sql.run(
          `UPDATE reminders SET at_count = ?, text = ?, reached_at = ?, todo_id = CASE WHEN ? IS NULL THEN NULL
             ELSE todo_id END, updated_at = ?, version = version + 1 WHERE id = ?`,
          next.at,
          next.text,
          reachedAt,
          reachedAt,
          at,
          old.id,
        );
      }
    }
    for (const { at: atCount, text } of after.filter(({ id }) => !before.some((old) => old.id === id))) {
      await sql.run(
        `INSERT INTO reminders (id, entry_id, at_count, text, reached_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        entryId,
        atCount,
        text,
        atCount <= count ? at : null,
        at,
        at,
      );
    }
  }

  /** Marks what the count went past, and adds the to-dos that were waiting for it. */
  async function reach(sql: Sql, id: string, before: number | null) {
    const entry = await mustRead(sql, id);
    const { gameId, counter, placeId, personIds } = entry;
    if (before === null || counter.count === null) return;
    const playthroughId = (await ensurePlaythrough(sql, gameId, tools)).id;
    const at = now().toISOString();
    for (const reminder of crossed(entry.reminders, before, counter.count)) {
      let todoId: string | null = null;
      if (reminder.text) {
        const owner = { gameId, playthroughId };
        todoId = await insertTodo(sql, owner, { text: reminder.text, placeId, pinned: true, sourceId: id });
        await savePeople(sql, gameId, todoId, personIds);
        // Reaching the count says that something is next, not what.
        const { hidden } = await mustShow(sql, id);
        if (hidden.includes('steps')) {
          const parts = ['text', ...hidden.filter((part) => part === 'place' || part === 'people')];
          await saveHidden(sql, { gameId, kind: 'entry', id: todoId, at }, { parts, label: null });
        }
      }
      await sql.run(
        'UPDATE reminders SET reached_at = ?, todo_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        at,
        todoId,
        at,
        reminder.id,
      );
    }
  }

  type Ticked = { id: string; done_at: string | null; finished_itself: number };
  /** Sets when something was done, exactly as it is given. */
  const tick = (sql: Sql, { id, done_at, finished_itself }: Ticked) =>
    sql.run(
      'UPDATE entries SET done_at = ?, finished_itself = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      done_at,
      finished_itself,
      now().toISOString(),
      id,
    );

  /** Finishes a checklist with its last step, or reopens it, when the player asked for that. */
  async function followSteps(sql: Sql, id: string | null) {
    const list = id && (await read(sql, id));
    if (!list) return;
    const { counter, steps, doneAt, finishedItself, reminders } = list;
    const progress = checklistOf(steps);
    if (counter.count !== null || !progress) return;
    const state = afterCount(
      { ...counter, count: progress.done, target: progress.total },
      { done: Boolean(doneAt), finishedItself },
    );
    if (state.done === Boolean(doneAt)) return;
    await saveProgress(sql, list.id, {
      counter,
      doneAt: state.done ? now().toISOString() : null,
      finishedItself: state.finishedItself,
      reminders,
    });
  }

  /** Finishes or reopens it when the new count calls for that. */
  function progressAfter(entry: Progress, counter: Entry['counter']): Progress {
    const next = { ...checkCounter(counter), autoFinish: counter.autoFinish };
    const state = afterCount(next, { done: Boolean(entry.doneAt), finishedItself: entry.finishedItself });
    return {
      counter: next,
      doneAt: state.done ? (entry.doneAt ?? now().toISOString()) : null,
      finishedItself: state.finishedItself,
      reminders: entry.reminders,
    };
  }

  async function fileIn(sql: Sql, id: string, { kind, discoveryType, tabId }: Filing, position: number) {
    const { gameId } = await mustRead(sql, id);
    await checkOwnTab(sql, gameId, tabId);
    await sql.run(
      `UPDATE entries SET kind = ?, discovery_type = ?, tab_id = ?, position = ?, updated_at = ?, version = version + 1
       WHERE id = ?`,
      kind,
      discoveryType,
      tabId,
      position,
      now().toISOString(),
      id,
    );
  }

  /** Nothing in it changed, so it isn't a newer note than before. */
  const setPosition = (sql: Sql, id: string, position: number) =>
    sql.run(
      'UPDATE entries SET position = ?1, version = version + 1 WHERE id = ?2 AND position <> ?1',
      position,
      id,
    );

  /** Deletes an entry or brings it back. The row itself stays. */
  /** Inside a transaction that is open already. */
  async function setDeletedIn(sql: Sql, id: string, deleted: boolean): Promise<void> {
    const at = now().toISOString();
    const row = await sql.first<{ parent_id: string | null }>(
      'SELECT parent_id FROM entries WHERE id = ?',
      id,
    );
    await sql.run(
      'UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      deleted ? at : null,
      at,
      id,
    );
    await followSteps(sql, row?.parent_id ?? null);
  }
  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction((sql) => setDeletedIn(sql, id, deleted));

  /**
   * Trip of a note, stop 3 of 7: it becomes a row in the table `entries`. `sql` belongs to a transaction
   * that is open already, so everything in here is saved together.
   *
   * The first entry of a game also starts its playthrough.
   */
  async function insert(sql: Sql, input: NewEntry): Promise<Entry> {
    const { gameId, kind } = input;
    const details = parseEntryDetails({ ...blankEntry, ...input });
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    if (input.sourceId && (await mustRead(sql, input.sourceId)).gameId !== gameId) {
      throw new Error('This can only be about something in the same game.');
    }
    const placeId = await resolvePlace(sql, tools, { gameId, playthroughId: playthrough.id }, details);
    await checkOwnTab(sql, gameId, details.tabId);
    const at = now().toISOString();
    const id = newId();
    await sql.run(
      `INSERT INTO entries
             (id, game_id, playthrough_id, kind, text, original_text, aliases, details, place, place_id, discovery_type, tab_id,
              needs_return, stage, needs, clues, solution, pinned, source_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      gameId,
      playthrough.id,
      kind,
      details.text,
      details.text,
      JSON.stringify(details.aliases),
      details.details,
      details.place,
      placeId,
      details.discoveryType,
      details.tabId,
      Number(details.needsReturn),
      ...discoveryParts(kind, details),
      Number(details.pinned),
      input.sourceId ?? null,
      at,
      at,
    );
    await savePeople(sql, gameId, id, details.personIds);
    await saveLinks(sql, { id, gameId, kind }, details);
    if (kind === 'todo') {
      const blank = { counter: blankEntry.counter, doneAt: null, finishedItself: false, reminders: [] };
      await saveProgress(sql, id, progressAfter(blank, details.counter));
      await saveSteps(sql, { id, gameId, playthroughId: playthrough.id }, [], details.steps);
      await saveReminders(sql, id, [], details.reminders, details.counter.count ?? 0);
    } else if (details.counter.count !== null) {
      await saveAmount(sql, id, details.counter.count);
    }
    for (const photo of input.photos ?? []) {
      await insertPhoto(sql, tools, gameId, { ...wholeGame, entryId: id }, photo);
    }
    if (input.from) {
      const owner = { personId: null, placeId: null, entryId: id };
      await insertLink(sql, tools, gameId, input.from.link, owner, input.from.place);
    }
    const entry = await read(sql, id);
    // It was written a moment ago, so only its game can be gone. The transaction takes the row back out.
    if (!entry) throw new GoneError('game');
    return entry;
  }

  const markGoal = (sql: Sql, id: string, at: string | null) =>
    sql.run(
      'UPDATE entries SET goal_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      at,
      now().toISOString(),
      id,
    );

  /** Makes these the goals of a game: to-dos it has, and new ones. Every other open to-do stops being one. */
  async function setGoalsIn(sql: Sql, gameId: string, { picked, added }: Goals): Promise<void> {
    const at = now().toISOString();
    const todos = await sql.all<{ id: string; goal_at: string | null }>(
      `SELECT id, goal_at FROM entries WHERE game_id = ?1 AND kind = 'todo' AND done_at IS NULL
         AND deleted_at IS NULL AND playthrough_id = ${currentRunOf('?1')}`,
      gameId,
    );
    for (const { id, goal_at: since } of todos) {
      if (picked.includes(id) !== (since !== null)) await markGoal(sql, id, since === null ? at : null);
    }
    let moment = Date.parse(at);
    for (const text of added) {
      const { id } = await insert(sql, { gameId, kind: 'todo', text });
      // One after the other, so they stay in the order they were written in.
      await markGoal(sql, id, new Date((moment += 1)).toISOString());
    }
  }

  return {
    /** For starting a session with other goals than there were. */
    setGoalsIn,
    /** For a larger save. With null it is no goal any more. */
    markGoalIn: markGoal,
    setGoals: (gameId: string, goals: Goals, draft?: string): Promise<void> =>
      db.transaction(async (sql) => {
        await setGoalsIn(sql, gameId, goals);
        if (draft) await retireDraft(sql, draft);
      }),
    /** `at` puts one back in its place among the goals. */
    setGoal: (id: string, isGoal: boolean, at: string | null = null): Promise<void> =>
      db.transaction((sql) => markGoal(sql, id, isGoal ? (at ?? now().toISOString()) : null)),

    list: (gameId: string): Promise<Entry[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<EntryRow>(
          `${selectEntries} AND entries.game_id = ? ORDER BY entries.created_at DESC, entries.id`,
          gameId,
        );
        return withoutHidden(sql, await withLinks(sql, rows), gameId);
      }),

    find: (id: string): Promise<Entry | null> =>
      db.read(async (sql) => {
        const entry = await read(sql, id);
        return entry && ((await withoutHidden(sql, [entry], entry.gameId))[0] ?? null);
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (id: string): Promise<Entry | null> => db.read((sql) => read(sql, id)),

    /** For adding one as part of a larger save. */
    addIn: insert,
    /** Changes how many there are of a note, as part of a larger save. Returns how many there were. */
    setAmountIn: async (sql: Sql, id: string, amount: number | null): Promise<number | null> => {
      const { kind, counter } = await mustRead(sql, id);
      if (kind === 'todo') throw new Error('A to-do has a count of its own.');
      await saveAmount(sql, id, amount);
      return counter.count;
    },
    /** `draft` is what it was written in, which is used up in the same save. */
    add: (input: NewEntry, draft?: string): Promise<Entry> =>
      db.transaction(async (sql) => {
        if (draft) await retireDraft(sql, draft);
        return insert(sql, input);
      }),

    /** With a `kind` a note can go to another category, which may be saved as another kind. */
    edit(
      id: string,
      { kind: wanted, ...input }: EntryDetails & { kind?: EntryKind },
      draft?: string,
    ): Promise<Entry> {
      return db.transaction(async (sql) => {
        if (draft) await retireDraft(sql, draft);
        const next = parseEntryDetails(input);
        const entry = await mustRead(sql, id);
        const { gameId } = entry;
        // A to-do stays one, and nothing else becomes one.
        const kind = wanted && wanted !== 'todo' && entry.kind !== 'todo' ? wanted : entry.kind;
        // One level only, so a checklist can never end up inside itself.
        if (entry.parentId && next.steps.length > 0) {
          throw new ValidationError('A step can’t have steps of its own.');
        }
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const before = await sql.first<Pick<EntryRow, 'place_id' | 'tab_id'>>(
          'SELECT place_id, tab_id FROM entries WHERE id = ?',
          id,
        );
        const placeId = await resolvePlace(
          sql,
          tools,
          { gameId, playthroughId: playthrough.id },
          next,
          before?.place_id,
        );
        // Like a place, a deleted tab can still come back.
        const goneTab = await sql.first<{ id: string }>(
          'SELECT id FROM own_tabs WHERE id = ? AND deleted_at IS NOT NULL',
          before?.tab_id ?? null,
        );
        await checkOwnTab(sql, gameId, next.tabId);
        await sql.run(
          `UPDATE entries SET kind = ?, text = ?, aliases = ?, details = ?, place = ?, place_id = ?, discovery_type = ?,
             tab_id = ?, needs_return = ?, stage = ?, needs = ?, clues = ?, solution = ?, pinned = ?, updated_at = ?, version = version + 1
           WHERE id = ?`,
          kind,
          next.text,
          JSON.stringify(next.aliases),
          next.details,
          next.place,
          placeId,
          next.discoveryType,
          next.tabId ?? goneTab?.id ?? null,
          Number(next.needsReturn),
          ...discoveryParts(kind, next),
          Number(next.pinned),
          now().toISOString(),
          id,
        );
        const isMoved =
          kind !== entry.kind || next.discoveryType !== entry.discoveryType || next.tabId !== entry.tabId;
        if (isMoved) await setPosition(sql, id, 0);
        await followRename(sql, gameId, titleOf(entry.text), titleOf(next.text), now().toISOString());
        await savePeople(sql, gameId, id, next.personIds);
        await saveLinks(sql, { id, gameId, kind }, next);
        if (entry.kind === 'todo') {
          await saveProgress(sql, id, progressAfter(entry, next.counter));
          await saveSteps(sql, { id, gameId, playthroughId: playthrough.id }, entry.steps, next.steps);
          // Set against the old count first, so a new reminder and the count that reaches it can come together.
          await saveReminders(
            sql,
            id,
            entry.reminders,
            next.reminders,
            entry.counter.count ?? next.counter.count ?? 0,
          );
          await reach(sql, id, entry.counter.count);
          await followSteps(sql, id);
        } else if (next.counter.count !== entry.counter.count) {
          await saveAmount(sql, id, next.counter.count);
        }
        return mustShow(sql, id);
      });
    },

    setDone: (id: string, done: boolean): Promise<Entry> =>
      db.transaction(async (sql) => {
        const { counter, reminders, parentId } = await mustRead(sql, id);
        // The player decided this one, so a later count won't undo it.
        await saveProgress(sql, id, {
          counter,
          doneAt: done ? now().toISOString() : null,
          finishedItself: false,
          reminders,
        });
        await followSteps(sql, parentId);
        return mustShow(sql, id);
      }),

    /**
     * Ticks a step of a checklist or opens it again. Returns what takes it back, with the days on which the
     * step and its list were done before.
     */
    tickStep: async (id: string, done: boolean): Promise<() => Promise<void>> => {
      const readTicks = (sql: Sql, parentId: string | null) =>
        sql.all<Ticked>('SELECT id, done_at, finished_itself FROM entries WHERE id IN (?, ?)', id, parentId);
      const { parentId, before } = await db.transaction(async (sql) => {
        const step = await mustRead(sql, id);
        const ticks = await readTicks(sql, step.parentId);
        await saveProgress(sql, id, {
          ...step,
          doneAt: done ? now().toISOString() : null,
          finishedItself: false,
        });
        await followSteps(sql, step.parentId);
        return { parentId: step.parentId, before: ticks };
      });
      return () =>
        db.transaction(async (sql) => {
          for (const one of before) if (one.id === id) await tick(sql, one);
          await followSteps(sql, parentId);
          // Only the day goes back. Whether the list is done now follows from its steps.
          const list = before.find((one) => one.id === parentId);
          const after = (await readTicks(sql, parentId)).find((one) => one.id === parentId);
          if (list?.done_at && after?.done_at && after.done_at !== list.done_at) await tick(sql, list);
        });
    },

    /** Adds to the count, never below 0. Fast taps all count, because each one reads the latest. */
    addToCount: (id: string, amount: number): Promise<{ before: Entry; after: Entry }> =>
      db.transaction(async (sql) => {
        const before = await mustRead(sql, id);
        const shown = await mustShow(sql, id);
        const { count } = before.counter;
        if (count === null) throw new ValidationError('This isn’t a counter.');
        const counter = { ...before.counter, count: Math.max(0, count + amount) };
        await saveProgress(sql, id, progressAfter(before, counter));
        await reach(sql, id, count);
        await followSteps(sql, before.parentId);
        return { before: shown, after: await mustShow(sql, id) };
      }),

    /**
     * The same to-do from the start, for what has to be done again: the count at 0, no step ticked, and
     * reminders that can come again. To-dos that a reminder added stay. Returns what takes it back.
     */
    startOver: async (id: string): Promise<() => Promise<void>> => {
      type Reached = { id: string; reached_at: string | null; todo_id: string | null };
      const reach = (sql: Sql, reminder: Reached) =>
        sql.run(
          'UPDATE reminders SET reached_at = ?, todo_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          reminder.reached_at,
          reminder.todo_id,
          now().toISOString(),
          reminder.id,
        );
      const { before, steps, reminders } = await db.transaction(async (sql) => {
        const old = await mustRead(sql, id);
        const ticked = await sql.all<Ticked>(
          'SELECT id, done_at, finished_itself FROM entries WHERE parent_id = ? AND deleted_at IS NULL AND done_at IS NOT NULL',
          id,
        );
        const reached = await sql.all<Reached>(
          'SELECT id, reached_at, todo_id FROM reminders WHERE entry_id = ? AND deleted_at IS NULL AND reached_at IS NOT NULL',
          id,
        );
        for (const step of ticked) await tick(sql, { ...step, done_at: null, finished_itself: 0 });
        for (const reminder of reached) await reach(sql, { ...reminder, reached_at: null, todo_id: null });
        await saveProgress(sql, id, {
          ...old,
          counter: { ...old.counter, count: old.counter.count === null ? null : 0 },
          doneAt: null,
          finishedItself: false,
        });
        return { before: old, steps: ticked, reminders: reached };
      });
      return () =>
        db.transaction(async (sql) => {
          for (const step of steps) await tick(sql, step);
          for (const reminder of reminders) await reach(sql, reminder);
          await saveProgress(sql, id, before);
        });
    },

    /** Puts count, target, completion and reminders back together, for undo. */
    putBack: (id: string, before: Progress & { hidden?: string[] }): Promise<void> =>
      db.transaction(async (sql) => {
        const { target, unit } = (await mustRead(sql, id)).counter;
        // A screen that wasn't told the total can't put it back, and didn't change it.
        const counter = before.hidden?.includes('target')
          ? { ...before.counter, target, unit }
          : before.counter;
        await saveProgress(sql, id, { ...before, counter });
        const at = now().toISOString();
        for (const { id: reminderId } of before.reminders.filter(({ reachedAt }) => !reachedAt)) {
          await sql.run(
            `UPDATE entries SET deleted_at = ?, updated_at = ?, version = version + 1
             WHERE id = (SELECT todo_id FROM reminders WHERE id = ?)`,
            at,
            at,
            reminderId,
          );
          await sql.run(
            'UPDATE reminders SET reached_at = NULL, todo_id = NULL, updated_at = ? WHERE id = ?',
            at,
            reminderId,
          );
        }
        const row = await sql.first<{ parent_id: string | null }>(
          'SELECT parent_id FROM entries WHERE id = ?',
          id,
        );
        await followSteps(sql, row?.parent_id ?? null);
      }),

    /** Pinned and still open, from every game that isn't archived. The newest is first, and a tap on + moves none. */
    listPinned: (): Promise<Entry[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<EntryRow>(
          `${selectEntries} AND entries.pinned = 1 AND entries.done_at IS NULL AND NOT EXISTS (
             SELECT 1 FROM library_entries WHERE game_id = entries.game_id AND archived_at IS NOT NULL
           ) ORDER BY entries.created_at DESC, entries.id`,
        );
        return withoutHidden(sql, await withLinks(sql, rows));
      }),

    /** Every to-do that is still open, without the steps, from every game that isn't archived. */
    listTodos: (): Promise<Entry[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<EntryRow>(
          `${selectEntries} AND entries.kind = 'todo' AND entries.done_at IS NULL AND entries.parent_id IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM library_entries WHERE game_id = entries.game_id AND archived_at IS NOT NULL
           ) ORDER BY entries.created_at DESC, entries.id`,
        );
        return withoutHidden(sql, await withLinks(sql, rows));
      }),

    /** Keeps it at the top of its lists and on the main page, or lets it go back to its place. */
    setPinned: (id: string, pinned: boolean): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE entries SET pinned = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          Number(pinned),
          now().toISOString(),
          id,
        ),
      ),

    /** Puts the steps of a checklist in this order. Any that aren't named keep their place after them. */
    orderSteps: (id: string, stepIds: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const { steps } = await mustRead(sql, id);
        const known = steps.map((step) => step.id);
        const order = [
          ...stepIds.filter((step) => known.includes(step)),
          ...known.filter((step) => !stepIds.includes(step)),
        ];
        for (const [position, step] of order.entries()) {
          await sql.run(
            `UPDATE entries SET position = ?1, updated_at = ?2, version = version + 1
             WHERE id = ?3 AND position <> ?1`,
            position,
            now().toISOString(),
            step,
          );
        }
      }),

    /**
     * Moves one to another tab. Everything written in it, and what is linked to it, stays as it is. It goes
     * before the ones the player put in order there, unless Undo says where it was.
     */
    file: (id: string, filing: Filing, position = 0): Promise<void> =>
      db.transaction((sql) => fileIn(sql, id, filing, position)),

    /**
     * Puts one in its place among the others of a folder, which `order` lists. One from another folder is
     * filed there first.
     */
    arrange: (id: string, order: string[], filing?: Filing): Promise<TakeBack> =>
      db.transaction(async (sql) => {
        const { gameId, kind, discoveryType, tabId, position } = await mustRead(sql, id);
        const before = await sql.all<{ id: string; position: number }>(
          `SELECT id, position FROM entries
           WHERE game_id = ? AND parent_id IS NULL AND id IN (SELECT value FROM json_each(?))`,
          gameId,
          JSON.stringify(order),
        );
        if (filing) await fileIn(sql, id, filing, 0);
        const known = new Set(before.map((one) => one.id));
        for (const [index, one] of order.filter((each) => known.has(each)).entries()) {
          await setPosition(sql, one, index + 1);
        }
        return () =>
          db.transaction(async (undoing) => {
            if (filing) await fileIn(undoing, id, { kind, discoveryType, tabId }, position);
            for (const one of before) await setPosition(undoing, one.id, one.position);
          });
      }),

    remove: (id: string) => setDeleted(id, true),
    /** The same as a part of a bigger save. */
    removeIn: (sql: Sql, id: string) => setDeletedIn(sql, id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type EntryRepository = ReturnType<typeof createEntryRepository>;
