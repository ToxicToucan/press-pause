/** The journal as an Excel file, and bringing such a file back in. */

import { inOrder, inTitleOrder } from '@/domain/basics/order';
import { describeClue, stages, whatItNeeds } from '@/domain/journal/clues';
import { linesOf } from '@/domain/journal/controls';
import { today } from '@/domain/basics/dates';
import { discoveryTypes, entryKinds } from '@/domain/journal/entry-kinds';
import { placeIdsOf, withoutHiddenText, type Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { goingLabel, goingOf, nextOf, wordsOfGoing } from '@/domain/sessions/going';
import { addressOf, linkKinds, nameOfLink } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { personKinds } from '@/domain/world/person';
import { placeTree, visiblePlacePath } from '@/domain/world/place';
import { toMinutes, totalLength } from '@/domain/sessions/play-time';
import { thoughtKinds } from '@/domain/games/review';
import {
  gameSheets,
  planImport,
  valuesOf,
  type GameChange,
  type GameValues,
  type ImportPlan,
  type LibraryGame,
  type NewGame,
} from '@/domain/files/spreadsheet';
import {
  longestCell,
  readWorkbook,
  writeWorkbook,
  type Sheet,
  type SheetColumn,
  type SheetValue,
} from '@/domain/files/xlsx';

import type { Database, Sql } from './database';
import { gameWriter, readCopies, readGames } from './games';
import type { RecordTools } from './record-tools';
import type { Journal } from './journal';
import { readPlayTime } from './play-time';
import { dropFinishesFromFile } from './state-changes';

const day = (instant: string | null) => (instant ? today(new Date(instant)) : null);
const joined = (parts: (string | null | undefined | false)[], between = ', ') =>
  parts.filter(Boolean).join(between) || null;

const text = (title: string, width = 18): SheetColumn => ({ title, kind: 'text', width });
const long = (title: string, width = 50): SheetColumn => ({ title, kind: 'long', width });
const number = (title: string): SheetColumn => ({ title, kind: 'number', width: 10 });
const date = (title: string): SheetColumn => ({ title, kind: 'date', width: 13 });

/** The sheets next to Games, in order. They are for reading, and importing leaves them alone. */
const journalSheets = {
  Journal: [
    text('Game', 28),
    text('Kind', 14),
    long('What it says'),
    long('Notes', 40),
    text('Type', 16),
    text('Where it stands', 16),
    text('Place', 28),
    text('Characters', 24),
    text('Needs', 24),
    long('Clues', 40),
    long('How it turned out', 30),
    text('Step of', 24),
    number('Count'),
    number('Out of'),
    date('Written'),
    date('Finished'),
    text('Other names', 24),
  ],
  Sessions: [
    text('Game', 28),
    date('Day'),
    number('Minutes'),
    long('Place', 24),
    long('What I was doing', 40),
    long("What's next", 40),
    long('What I got done', 40),
    long('Notes', 40),
    text('Which save', 20),
  ],
  Characters: [
    text('Game', 28),
    text('Name', 24),
    text('Kind', 10),
    text('Other names', 24),
    text('Status', 18),
    text('Affiliation', 20),
    text('Place', 28),
    long('Description', 40),
    long('Notes', 40),
  ],
  Places: [text('Game', 28), text('Place', 40), long('Notes'), text('Other names', 24)],
  Achievements: [text('Game', 28), text('Title', 34), date('Earned'), long('Notes')],
  Events: [text('Game', 28), text('What happened', 34), date('Day'), text('In the story', 24), long('Notes')],
  Links: [text('Game', 28), text('Name', 34), text('Kind', 10), text('Address', 60)],
} satisfies Record<string, SheetColumn[]>;
type JournalSheet = keyof typeof journalSheets;
type Rows = Record<JournalSheet, SheetValue[][]>;

/** Something longer than a cell can be goes on in the next row. */
function inPieces(words: string): string[] {
  const pieces: string[] = [];
  let rest = words;
  while (rest.length > longestCell) {
    const space = rest.lastIndexOf('\n', longestCell);
    const end = space > 0 ? space : longestCell - 1;
    pieces.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return [...pieces, rest];
}

/** Like a readable copy, it only asks for what a screen may show, and never says that a hidden thing exists. */
async function addGame(journal: Journal, { id, title: game }: Game, rows: Rows): Promise<void> {
  const [
    entries,
    sessions,
    places,
    people,
    links,
    ownTabs,
    page,
    controls,
    achievements,
    events,
    thoughts,
    goings,
  ] = await Promise.all([
    journal.entries.list(id),
    journal.sessions.list(id),
    journal.places.list(id),
    journal.people.list(id),
    journal.links.list(id),
    journal.ownTabs.list(id),
    journal.games.findNotes(id),
    journal.games.findControls(id),
    journal.achievements.list(id),
    journal.events.list(id),
    journal.reviews.list(id),
    journal.goings.list(id),
  ]);
  // As in every file that leaves the app, what is hidden is taken out before anything is written.
  const placeOf = (placeId: string | null) => visiblePlacePath(placeId, places);
  const known = people.filter(({ hidden }) => !hidden.includes('name'));
  const open = withoutHiddenText(entries);
  const parentOf = (entry: Entry) => entries.find((other) => other.id === entry.parentId);

  // The sheet called Journal has everything written about the game, in the same columns, so it can be
  // sorted and filtered as one list.
  if (page.trim()) for (const piece of inPieces(page.trim())) rows.Journal.push([game, 'Notes page', piece]);
  const going = goingOf(sessions, goings, open);
  if (going && !going.todo?.doneAt) rows.Journal.push([game, goingLabel, wordsOfGoing(going)]);
  for (const control of linesOf(controls)) rows.Journal.push([game, 'Controls', control]);
  for (const { kind, day: on, text: words } of thoughts) {
    rows.Journal.push([game, thoughtKinds[kind], words, ...Array<null>(11).fill(null), on]);
  }
  for (const entry of [...open].sort((a, b) => inOrder(a.createdAt, b.createdAt))) {
    const parent = parentOf(entry);
    // A checklist can hide its steps without hiding itself.
    if (parent && !parent.steps.some((step) => step.id === entry.id)) continue;
    rows.Journal.push([
      game,
      entry.parentId ? 'Step' : entryKinds[entry.kind],
      entry.text,
      entry.details,
      joined([
        ownTabs.find((tab) => tab.id === entry.tabId)?.name,
        entry.discoveryType && discoveryTypes[entry.discoveryType],
      ]),
      entry.stage && !entry.doneAt ? stages[entry.stage] : null,
      joined(placeIdsOf(entry).map(placeOf), '; '),
      joined(known.filter((person) => entry.personIds.includes(person.id)).map(({ name }) => name)),
      whatItNeeds(entry, open),
      joined(entry.clues.map(describeClue), '\n'),
      entry.solution,
      parent?.text ?? null,
      entry.counter.count,
      entry.counter.target,
      day(entry.createdAt),
      day(entry.doneAt),
      joined(entry.aliases),
    ]);
  }
  for (const session of [...sessions].sort((a, b) => inOrder(a.playedAt, b.playedAt))) {
    const { playedAt, minutes, place, doing, accomplished, notes, saveSlot } = session;
    rows.Sessions.push([
      game,
      day(playedAt),
      minutes,
      place,
      doing,
      nextOf(session, open),
      accomplished,
      notes,
      saveSlot ?? null,
    ]);
  }
  for (const person of known) {
    rows.Characters.push([
      game,
      person.name,
      personKinds[person.kind],
      joined([person.officialName, ...person.aliases]),
      person.status,
      person.affiliation,
      placeOf(person.placeId),
      person.description,
      person.notes,
    ]);
  }
  for (const { place } of placeTree(places)) {
    const path = placeOf(place.id);
    if (path) rows.Places.push([game, path, place.notes, joined(place.aliases)]);
  }
  for (const { title, earnedOn, notes, hidden } of achievements) {
    if (!hidden.includes('title')) rows.Achievements.push([game, title, earnedOn, notes]);
  }
  for (const { title, day: on, storyDate, notes, hidden } of events) {
    if (!hidden.includes('title')) rows.Events.push([game, title, on, storyDate, notes]);
  }
  for (const link of links) {
    // A link about someone whose name is hidden can give that name away.
    const isAboutShown =
      (!link.personId || known.some((person) => person.id === link.personId)) &&
      (!link.placeId || placeOf(link.placeId) !== null) &&
      (!link.entryId || open.some((entry) => entry.id === link.entryId));
    if (link.hidden.length === 0 && isAboutShown) {
      rows.Links.push([
        game,
        nameOfLink(link),
        link.kind && linkKinds[link.kind],
        pdfIn(link.url) ? null : addressOf(link),
      ]);
    }
  }
}

/** Every game with its copies and collections, as a spreadsheet shows them. */
async function readLibrary(sql: Sql): Promise<LibraryGame[]> {
  const games = await readGames(sql);
  const copies = new Map<string, LibraryGame['copies']>();
  for (const { gameId, ...copy } of await readCopies(sql)) {
    copies.set(gameId, [...(copies.get(gameId) ?? []), copy]);
  }
  const names = new Map(
    (
      await sql.all<{ id: string; name: string }>(
        'SELECT id, name FROM collections WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE, id',
      )
    ).map(({ id, name }) => [id, name]),
  );
  return games.map((game) => ({
    ...game,
    copies: copies.get(game.id) ?? [],
    collections: [...names].filter(([id]) => game.collectionIds.includes(id)).map(([, name]) => name),
  }));
}

/** Every game and what was written about it, as an Excel file. */
export async function createSpreadsheet(journal: Journal): Promise<Uint8Array> {
  const games = (await journal.spreadsheet.library()).sort((a, b) => inTitleOrder(a.title, b.title));
  const rows: Rows = {
    Journal: [],
    Sessions: [],
    Characters: [],
    Places: [],
    Achievements: [],
    Events: [],
    Links: [],
  };
  for (const game of games) await addGame(journal, game, rows);
  const [visible, original] = gameSheets(games, ({ lastPlayedAt }) => day(lastPlayedAt));
  const others: Sheet[] = (Object.keys(journalSheets) as JournalSheet[])
    .filter((name) => rows[name].length > 0)
    .map((name) => ({ name, columns: journalSheets[name], rows: rows[name] }));
  return writeWorkbook([visible, ...others, original]);
}

const detailFields = [
  'title',
  'officialTitle',
  'genre',
  'platform',
  'region',
  'releaseYear',
  'ownership',
  'format',
  'store',
] as const;
const statusFields = [
  'playState',
  'story',
  'overall',
  'rating',
  'finishedOn',
  'priority',
  'wantsToPlay',
  'wantsToBuy',
  'wantsReplay',
  'favorite',
  'review',
] as const;

function pickFields<K extends keyof GameValues>(values: Partial<GameValues>, fields: readonly K[]) {
  return Object.fromEntries(
    fields.filter((field) => values[field] !== undefined).map((field) => [field, values[field]]),
  ) as Partial<Pick<GameValues, K>>;
}

/** What was there before, so it can be put back. */
type Undo = {
  games: string[];
  copies: string[];
  collections: string[];
  /** `minutes` is how much play time was added, less than 0 when some was taken off. */
  changes: (GameChange & { minutes: number })[];
};

/** Adds hours that weren't played with the timer. They count as extra and never change a session. */
const addMinutes = (sql: Sql, gameId: string, minutes: number, at: string) =>
  sql.run(
    'UPDATE library_entries SET extra_minutes = extra_minutes + ?, updated_at = ? WHERE game_id = ?',
    minutes,
    at,
    gameId,
  );

/** Writing the Excel file, and bringing one in as a single change with one Undo. */
export function createSpreadsheetRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;
  const writer = gameWriter(tools);

  /** Puts a game in the collections named in the list, and makes the ones that are new. */
  async function setCollections(sql: Sql, gameId: string, wanted: string[], undo: Undo) {
    const known = await sql.all<{ id: string; name: string }>(
      'SELECT id, name FROM collections WHERE deleted_at IS NULL',
    );
    const ids: string[] = [];
    for (const name of wanted) {
      const found = known.find((one) => one.name.toLowerCase() === name.toLowerCase());
      const id = found?.id ?? newId();
      if (!found) {
        const at = now().toISOString();
        await sql.run(
          'INSERT INTO collections (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
          id,
          name,
          at,
          at,
        );
        undo.collections.push(id);
      }
      ids.push(id);
    }
    await sql.run(
      `DELETE FROM collection_games WHERE game_id = ?
       AND collection_id IN (SELECT id FROM collections WHERE deleted_at IS NULL)`,
      gameId,
    );
    for (const id of new Set(ids)) {
      await sql.run('INSERT INTO collection_games (collection_id, game_id) VALUES (?, ?)', id, gameId);
    }
  }

  /** Returns how many minutes that added. */
  async function setHours(sql: Sql, id: string, hours: number | null): Promise<number> {
    const { sitting, plays, otherMinutes } = await readPlayTime(sql, id);
    const at = now();
    // Can be less than 0, when a total was typed in and a session was deleted after that. Games show 0 then.
    const time = { sitting, plays: plays.filter(({ endedAt }) => endedAt !== null), otherMinutes: 0 };
    const minutes = Math.round((hours ?? 0) * 60) - toMinutes(totalLength(time, at.getTime())) - otherMinutes;
    await addMinutes(sql, id, minutes, at.toISOString());
    return minutes;
  }

  async function setValues(sql: Sql, id: string, values: Partial<GameValues>, undo: Undo): Promise<number> {
    const game = await writer.mustRead(sql, id);
    const details = pickFields(values, detailFields);
    if (Object.keys(details).length > 0) await writer.edit(sql, id, { ...game, ...details });
    const status = {
      ...pickFields(values, statusFields),
      ...(values.isArchived !== undefined && { archived: values.isArchived }),
    };
    if (Object.keys(status).length > 0) await writer.setStatus(sql, id, status, 'file');
    const minutes = values.hours === undefined ? 0 : await setHours(sql, id, values.hours);
    if (values.collections) await setCollections(sql, id, values.collections, undo);
    return minutes;
  }

  async function add(sql: Sql, { values, copies }: NewGame, undo: Undo) {
    const { id } = await writer.add(sql, values);
    const { title: _, ...rest } = values;
    const others = Object.fromEntries(
      Object.entries(rest).filter(([field]) => !(detailFields as readonly string[]).includes(field)),
    );
    await setValues(sql, id, others, undo);
    for (const copy of copies) await writer.insertCopy(sql, id, copy);
    undo.games.push(id);
  }

  /** Changes one game, and notes how it was. */
  async function change(
    sql: Sql,
    { id, set, copies, title }: GameChange,
    library: LibraryGame[],
    undo: Undo,
  ) {
    const game = library.find((one) => one.id === id);
    if (!game) throw new Error('This game is no longer in the library.');
    const { hours: _, ...rest } = set;
    const before = valuesOf(game);
    const old = Object.fromEntries(
      Object.keys(rest).map((field) => [field, before[field as keyof GameValues]]),
    );
    const minutes = await setValues(sql, id, set, undo);
    undo.changes.push({ id, title, copies: [], set: old, minutes });
    for (const copy of copies) undo.copies.push(await writer.insertCopy(sql, id, copy));
  }

  const setDeleted = (sql: Sql, table: 'games' | 'editions' | 'collections', id: string) => {
    const at = now().toISOString();
    return sql.run(
      `UPDATE ${table} SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
      at,
      at,
      id,
    );
  };

  return {
    library: (): Promise<LibraryGame[]> => db.read(readLibrary),

    /** Reads the file and says what it would do. Changes nothing. */
    preview: async (file: Uint8Array, dayFirst: boolean): Promise<ImportPlan> =>
      planImport(readWorkbook(file), await db.read(readLibrary), dayFirst),

    /** Does all of it, or nothing. Returns what puts it back. */
    async apply({ added, changed }: Pick<ImportPlan, 'added' | 'changed'>): Promise<() => Promise<void>> {
      const undo: Undo = { games: [], copies: [], collections: [], changes: [] };
      await db.transaction(async (sql) => {
        // Last first, because the newest game goes on top.
        for (const game of [...added].reverse()) await add(sql, game, undo);
        const library = await readLibrary(sql);
        for (const game of changed) await change(sql, game, library, undo);
      });
      return () =>
        db.transaction(async (sql) => {
          for (const { id, set, minutes } of undo.changes) {
            if (set.playState) await writer.undoState(sql, id, set.playState);
            await setValues(sql, id, set, undo);
            if (minutes !== 0) await addMinutes(sql, id, -minutes, now().toISOString());
          }
          for (const id of undo.copies) await setDeleted(sql, 'editions', id);
          for (const id of undo.games) {
            await dropFinishesFromFile(sql, id);
            await setDeleted(sql, 'games', id);
          }
          for (const id of undo.collections) await setDeleted(sql, 'collections', id);
        });
    },
  };
}

export type SpreadsheetRepository = ReturnType<typeof createSpreadsheetRepository>;
