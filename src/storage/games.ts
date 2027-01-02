/** Games: adding, changing, listing and reading them, with their play state, progress and rating. */

import { today } from '@/domain/basics/dates';
import {
  formats,
  genres,
  ownerships,
  pageColors,
  parseCopy,
  parseDescription,
  parseGameDetails,
  playStates,
  priorities,
  type Copy,
  type CopyDetails,
  type Format,
  type Game,
  type GameDetails,
  type GameInput,
  type GameStatus,
  type Genre,
  type Ownership,
  type PageColors,
  type Playthrough,
  type PlayState,
  type Priority,
  type GamePictures,
} from '@/domain/games/game';
import { GoneError } from '@/domain/basics/errors';
import { toKind } from '@/domain/games/kinds';
import {
  applyLayout,
  layoutChoices,
  readOwnLayouts,
  startingLayout,
  type GameLook,
} from '@/domain/games/layouts';
import { photoCode, photoIdOf, type Photo } from '@/domain/pictures/picture';
import { fromParts, toParts } from '@/domain/games/review';
import { readRating } from '@/domain/games/score';
import { toSections } from '@/domain/games/sections';

import type { RecordTools } from './record-tools';
import { notInDeletedRun, otherExtraMinutes } from './run-sql';
import type { Database, Sql } from './database';
import { photosAndLinksToRuns } from './migrations';
import {
  dropChange,
  filledToday,
  giveChangesToRun,
  noteChange,
  putBackStateTime,
  type StateChange,
} from './state-changes';

type CopyRow = {
  platform: string | null;
  region: string | null;
  release_year: number | null;
  ownership: string | null;
  format: string | null;
  store: string | null;
};

type GameRow = CopyRow & {
  id: string;
  kind: string;
  title: string;
  official_title: string | null;
  genre: string | null;
  developer: string | null;
  publisher: string | null;
  players: string | null;
  cover: string | null;
  banner: string | null;
  spine: string | null;
  cover_colors: string | null;
  page_colors: string | null;
  play_state: string;
  wants_to_play: number;
  wants_to_buy: number;
  favorite: number;
  story: number | null;
  overall: number | null;
  score: number | null;
  score_as: string | null;
  part_stars: string | null;
  review: string | null;
  priority: string | null;
  wants_replay: number;
  hides_progress: number;
  finished_on: string | null;
  queue_position: number | null;
  collection_ids: string | null;
  sections: string | null;
  tabs: string | null;
  tab_order: string | null;
  focus_tabs: string | null;
  starting_tabs: string | null;
  lookup_id: string | null;
  play_minutes: number;
  last_played_at: string | null;
  state_changed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

const divide = (value: number | null, by: number) => (value === null ? null : value / by);
const multiply = (value: number | null, by: number) => (value === null ? null : Math.round(value * by));

/** From a row of the database to the details of a copy. A word this version doesn't know becomes empty. */
const toCopy = (row: CopyRow): CopyDetails => ({
  platform: row.platform,
  region: row.region,
  releaseYear: row.release_year,
  ownership: row.ownership && row.ownership in ownerships ? (row.ownership as Ownership) : null,
  format: row.format && row.format in formats ? (row.format as Format) : null,
  store: row.store,
});

/**
 * A row as the rest of the app knows it. A saved word it doesn't know, such as from a newer
 * version, becomes the default.
 */
// Shares of 100 and ratings are kept as ten times the number, because whole numbers never pick up a
// rounding error.
const toGame = (row: GameRow): Game => ({
  id: row.id,
  kind: toKind(row.kind),
  title: row.title,
  officialTitle: row.official_title,
  genre: row.genre && row.genre in genres ? (row.genre as Genre) : null,
  developer: row.developer,
  publisher: row.publisher,
  players: row.players,
  cover: row.cover,
  banner: row.banner,
  spine: row.spine,
  coverColors: row.cover_colors,
  pageColors: row.page_colors && row.page_colors in pageColors ? (row.page_colors as PageColors) : null,
  ...toCopy(row),
  playState: row.play_state in playStates ? (row.play_state as PlayState) : 'notStarted',
  wantsToPlay: row.wants_to_play === 1,
  wantsToBuy: row.wants_to_buy === 1,
  favorite: row.favorite === 1,
  story: divide(row.story, 10),
  overall: divide(row.overall, 10),
  rating: readRating(divide(row.score, 10), row.score_as),
  partRatings: toParts(row.part_stars),
  review: row.review,
  priority: row.priority && row.priority in priorities ? (row.priority as Priority) : null,
  wantsReplay: row.wants_replay === 1,
  hidesProgress: row.hides_progress === 1,
  finishedOn: row.finished_on,
  queuePosition: row.queue_position,
  collectionIds: row.collection_ids?.split(' ') ?? [],
  sections: row.sections,
  tabs: row.tabs,
  tabOrder: row.tab_order,
  focusTabs: row.focus_tabs,
  startingTabs: row.starting_tabs,
  lookupId: row.lookup_id,
  playMinutes: Math.max(0, Math.floor(row.play_minutes)),
  lastPlayedAt: row.last_played_at,
  stateChangedAt: row.state_changed_at,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** A game shows the details of its first edition until several can be managed. */
const firstEdition = `(
  SELECT id FROM editions WHERE game_id = games.id AND deleted_at IS NULL ORDER BY created_at, id LIMIT 1
)`;

const selectGames = `
  SELECT games.id, games.kind, games.title, games.official_title, games.genre, games.developer, games.publisher, games.players,
    games.cover, games.banner, games.spine, games.lookup_id,
    games.created_at,
    max(games.updated_at, entries.updated_at) AS updated_at,
    editions.platform, editions.region, editions.release_year, editions.ownership,
    editions.format, editions.store,
    entries.play_state, entries.wants_to_play, entries.wants_to_buy, entries.favorite, entries.archived_at,
    entries.story, entries.overall, entries.score, entries.score_as, entries.part_stars, entries.review,
    entries.priority, entries.wants_replay, entries.hides_progress, entries.finished_on, entries.queue_position,
    entries.sections, entries.tabs, entries.tab_order, entries.focus_tabs, entries.starting_tabs, entries.state_changed_at, entries.page_colors,
    (
      -- The index has the colors without the photo. SQLite wouldn't pick it by itself, and is a lot slower then.
      SELECT colors FROM pictures INDEXED BY picture_colors WHERE id = substr(games.cover, 7, instr(games.cover, '@') - 7)
    ) AS cover_colors,
    (
      SELECT group_concat(collection_id, ' ') FROM collection_games
      JOIN collections ON collections.id = collection_id AND collections.deleted_at IS NULL
      WHERE collection_games.game_id = games.id
    ) AS collection_ids,
    -- Every playthrough counts here, whichever one is current.
    entries.extra_minutes + ${otherExtraMinutes('games.id')}
      + coalesce((
          SELECT sum(minutes) FROM sessions
          WHERE sessions.game_id = games.id AND deleted_at IS NULL AND ${notInDeletedRun('sessions')}
        ), 0)
      + coalesce((
          SELECT sum(julianday(ended_at) - julianday(started_at)) * 1440 FROM plays
          WHERE plays.game_id = games.id AND session_id IS NULL AND deleted_at IS NULL
            AND ${notInDeletedRun('plays')}
        ), 0) + 0.001 AS play_minutes,
    (
      SELECT max(at) FROM (
        SELECT max(played_at) AS at FROM sessions
        WHERE sessions.game_id = games.id AND deleted_at IS NULL AND ${notInDeletedRun('sessions')}
        UNION ALL
        SELECT max(coalesce(ended_at, started_at)) FROM plays
        WHERE plays.game_id = games.id AND deleted_at IS NULL AND ${notInDeletedRun('plays')}
        UNION ALL
        -- With the timer turned off, a session has no other time.
        SELECT max(started_at) FROM sittings
        WHERE sittings.game_id = games.id AND ${notInDeletedRun('sittings')}
      )
    ) AS last_played_at
  FROM games
  JOIN library_entries AS entries ON entries.game_id = games.id
  LEFT JOIN editions ON editions.id = ${firstEdition}
  WHERE games.deleted_at IS NULL`;

/** The playthrough that is open now, or null when the game doesn't have one yet. */
async function currentPlaythrough(sql: Sql, gameId: string): Promise<Playthrough | null> {
  const row = await sql.first<{ id: string; game_id: string; edition_id: string; started_at: string }>(
    `SELECT id, game_id, edition_id, started_at FROM playthroughs
     WHERE game_id = ? AND is_current = 1 AND deleted_at IS NULL`,
    gameId,
  );
  return row && { id: row.id, gameId: row.game_id, editionId: row.edition_id, startedAt: row.started_at };
}

/** The playthrough new entries belong to, started here if this is the first one. */
export async function ensurePlaythrough(
  sql: Sql,
  gameId: string,
  { now, newId }: RecordTools,
): Promise<Playthrough> {
  const existing = await currentPlaythrough(sql, gameId);
  if (existing) return existing;

  const edition = await sql.first<{ id: string }>(
    `SELECT editions.id FROM editions JOIN games ON games.id = editions.game_id
     WHERE games.id = ? AND games.deleted_at IS NULL AND editions.deleted_at IS NULL
     ORDER BY editions.created_at, editions.id LIMIT 1`,
    gameId,
  );
  if (!edition) throw new GoneError('game');

  const at = now().toISOString();
  // The same ID on every device, or two that write about a new game at once would each start a playthrough
  // of their own, and only one of them would show.
  const usual = `first-${gameId}`;
  const isTaken = await sql.first('SELECT 1 FROM playthroughs WHERE id = ?', usual);
  const playthrough = { id: isTaken ? newId() : usual, gameId, editionId: edition.id, startedAt: at };
  await sql.run(
    `INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    playthrough.id,
    gameId,
    edition.id,
    at,
    at,
    at,
  );
  await sql.exec(photosAndLinksToRuns);
  // Those of the controls stay with their game, whichever playthrough is on. The line before was about every game.
  await sql.run(
    'UPDATE photos SET playthrough_id = NULL WHERE is_controls = 1 AND playthrough_id IS NOT NULL',
  );
  await giveChangesToRun(sql, gameId, playthrough.id);
  return playthrough;
}

/**
 * The picture in a code such as "photo:1f0c@0.5,0.25,1.5", and NULL for a built-in one. The same as
 * `photoIdOf`, in SQL. Looking a picture up by its ID is quick, where trying every picture on every game
 * took seconds with a thousand of each.
 */
export const pictureIn = (code: string) =>
  `CASE WHEN substr(${code}, 1, 6) = 'photo:' THEN substr(${code}, 7, instr(${code} || '@', '@') - 7) END`;

/**
 * True for a picture no game, person, photo or map points at. Deleted ones still count, because they can
 * come back. The list is made once for all pictures. It can't have a NULL in it, or nothing would be unused.
 */
export const unusedPicture = `
  pictures.id NOT IN (
    SELECT used.id FROM (
      SELECT ${pictureIn('cover')} AS id FROM games
      UNION ALL SELECT ${pictureIn('banner')} FROM games
      UNION ALL SELECT ${pictureIn('spine')} FROM games
      UNION ALL SELECT ${pictureIn('portrait')} FROM people
      UNION ALL SELECT picture_id FROM photos
      UNION ALL SELECT picture_id FROM maps
    ) AS used WHERE used.id IS NOT NULL
  )`;

/** Drops pictures nothing uses any more, such as an earlier cover. Run it before anything can be undone. */
export const cleanUpPhotos = (db: Database): Promise<void> =>
  db.quietTransaction((sql) => sql.run(`DELETE FROM pictures WHERE ${unusedPicture}`));

type StatusChange = Partial<GameStatus> & { archived?: boolean };

/** What changes a game inside a transaction that someone else started. */
export function gameWriter(tools: RecordTools) {
  const { now, newId } = tools;

  const read = async (sql: Sql, id: string): Promise<Game | null> => {
    const row = await sql.first<GameRow>(`${selectGames} AND games.id = ?`, id);
    return row && toGame(row);
  };

  const mustRead = async (sql: Sql, id: string): Promise<Game> => {
    const game = await read(sql, id);
    if (!game) throw new GoneError('game');
    return game;
  };

  /** Adds a copy the player owns. */
  async function insertCopy(sql: Sql, gameId: string, copy: CopyDetails): Promise<string> {
    const id = newId();
    const at = now().toISOString();
    await sql.run(
      `INSERT INTO editions
         (id, game_id, platform, region, release_year, ownership, format, store, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      gameId,
      copy.platform,
      copy.region,
      copy.releaseYear,
      copy.ownership,
      copy.format,
      copy.store,
      at,
      at,
    );
    return id;
  }

  const updateCopy = (sql: Sql, id: string, copy: CopyDetails) =>
    sql.run(
      `UPDATE editions SET platform = ?, region = ?, release_year = ?, ownership = ?, format = ?, store = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`,
      copy.platform,
      copy.region,
      copy.releaseYear,
      copy.ownership,
      copy.format,
      copy.store,
      now().toISOString(),
      id,
    );

  /** The layout the player picked for new games. */
  async function usualLook(sql: Sql, genre: GameDetails['genre']): Promise<GameLook> {
    const rows = await sql.all<{ key: string; value: string }>(
      `SELECT key, value FROM settings WHERE key IN ('gameSections', 'startingLayout', 'ownLayouts')`,
    );
    const saved = (key: string) => rows.find((row) => row.key === key)?.value ?? null;
    const shared = toSections(saved('gameSections'));
    const choices = layoutChoices(shared, readOwnLayouts(saved('ownLayouts')));
    return applyLayout(startingLayout(choices, saved('startingLayout')), {
      shared,
      genre,
    });
  }

  async function setLook(sql: Sql, id: string, look: GameLook) {
    await sql.run(
      `UPDATE library_entries SET sections = ?, tabs = ?, tab_order = ?, starting_tabs = ?,
         updated_at = ?, version = version + 1
       WHERE game_id = ?`,
      look.sections,
      look.tabs,
      look.tabOrder,
      look.startingTabs,
      now().toISOString(),
      id,
    );
  }

  /** Without a `look` the game gets the layout for new games. */
  async function add(sql: Sql, input: GameInput, look?: GameLook): Promise<Game> {
    const details = parseGameDetails(input);
    const at = now().toISOString();
    const id = newId();
    await sql.run(
      `INSERT INTO games
         (id, title, official_title, genre, developer, publisher, players, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      details.title,
      details.officialTitle,
      details.genre,
      details.developer,
      details.publisher,
      details.players,
      parseDescription(input.description ?? null),
      at,
      at,
    );
    await insertCopy(sql, id, details);
    await sql.run(
      'INSERT INTO library_entries (game_id, created_at, updated_at) VALUES (?, ?, ?)',
      id,
      at,
      at,
    );
    const starts = look ?? (await usualLook(sql, details.genre));
    if (Object.values(starts).some((part) => part !== null)) await setLook(sql, id, starts);
    return mustRead(sql, id);
  }

  /** Changes a game's details and its first copy. */
  async function edit(sql: Sql, id: string, input: GameInput): Promise<Game> {
    const details = parseGameDetails(input);
    const at = now().toISOString();
    await mustRead(sql, id);
    await sql.run(
      `UPDATE games SET title = ?, official_title = ?, genre = ?, developer = ?, publisher = ?, players = ?,
         updated_at = ?, version = version + 1
       WHERE id = ?`,
      details.title,
      details.officialTitle,
      details.genre,
      details.developer,
      details.publisher,
      details.players,
      at,
      id,
    );
    if (input.description !== undefined) {
      await sql.run('UPDATE games SET description = ? WHERE id = ?', parseDescription(input.description), id);
    }
    const first = await sql.first<{ id: string }>(
      `SELECT ${firstEdition} AS id FROM games WHERE games.id = ?`,
      id,
    );
    if (first) await updateCopy(sql, first.id, details);
    return mustRead(sql, id);
  }

  /**
   * What Finished on says after a change of play state. Beaten fills in today when it is empty. A game
   * that goes there straight from Haven't started was most likely beaten long ago, so it stays empty.
   * Leaving Beaten on the day that was filled in means it was a slip.
   */
  async function finishedAfter(sql: Sql, game: Game, playState: PlayState): Promise<string | null> {
    const { id, playState: was, finishedOn } = game;
    if (playState === 'beaten') {
      return finishedOn ?? (was !== 'notStarted' || game.lastPlayedAt ? today(now()) : null);
    }
    return was === 'beaten' && (await filledToday(sql, tools, id, finishedOn)) ? null : finishedOn;
  }

  /** Changes the play state and what hangs on it: the day it was finished and the list of changes. */
  async function setStatus(
    sql: Sql,
    id: string,
    change: StatusChange,
    source: 'hand' | 'file' = 'hand',
  ): Promise<Game> {
    const game = await mustRead(sql, id);
    const at = now().toISOString();
    const next = { ...game, ...change };
    if (next.playState !== game.playState) {
      if (source === 'hand' && change.finishedOn === undefined) {
        next.finishedOn = await finishedAfter(sql, game, next.playState);
      }
      const isFilled = change.finishedOn === undefined && next.finishedOn !== game.finishedOn;
      await noteChange(sql, tools, {
        gameId: id,
        was: game.playState,
        state: next.playState,
        source,
        filledDay: isFilled ? (next.finishedOn ?? '') : null,
      });
    }
    const archivedAt = change.archived === undefined ? game.archivedAt : change.archived ? at : null;
    await sql.run(
      `UPDATE library_entries SET play_state = ?, wants_to_play = ?, wants_to_buy = ?, favorite = ?,
         story = ?, overall = ?, score = ?, score_as = ?, part_stars = ?, review = ?, priority = ?, wants_replay = ?, hides_progress = ?,
         finished_on = ?, archived_at = ?, updated_at = ?, version = version + 1
       WHERE game_id = ?`,
      next.playState,
      Number(next.wantsToPlay),
      Number(next.wantsToBuy),
      Number(next.favorite),
      multiply(next.story, 10),
      multiply(next.overall, 10),
      multiply(next.rating?.score ?? null, 10),
      next.rating?.as ?? null,
      fromParts(next.partRatings),
      next.review,
      next.priority,
      Number(next.wantsReplay),
      Number(next.hidesProgress),
      next.finishedOn,
      archivedAt,
      at,
      id,
    );
    return mustRead(sql, id);
  }

  /** Undoes a change of play state, as if it never happened. */
  async function undoState(sql: Sql, id: string, before: PlayState): Promise<void> {
    const { playState, finishedOn } = await mustRead(sql, id);
    const dropped = await dropChange(sql, id, before, playState);
    if (!dropped) return void (await setStatus(sql, id, { playState: before }));
    await sql.run(
      `UPDATE library_entries SET play_state = ?, finished_on = ?, updated_at = ?, version = version + 1
       WHERE game_id = ?`,
      before,
      dropped.filled !== null && dropped.filled === finishedOn ? null : (finishedOn ?? dropped.emptied),
      now().toISOString(),
      id,
    );
    await putBackStateTime(sql, id, before);
  }

  return { read, mustRead, insertCopy, updateCopy, add, edit, setLook, finishedAfter, setStatus, undoState };
}

export const readGames = async (sql: Sql): Promise<Game[]> =>
  (await sql.all<GameRow>(`${selectGames} ORDER BY games.created_at DESC, games.id`)).map(toGame);

/**
 * Every change of a play state there has been, oldest first, without those of deleted games and
 * playthroughs.
 */
export const readStateChanges = (sql: Sql): Promise<StateChange[]> =>
  sql.all<StateChange>(
    `SELECT state_changes.id, state_changes.game_id AS gameId, playthrough_id AS playthroughId,
       was, state, source, changed_at AS at
     FROM state_changes JOIN games ON games.id = state_changes.game_id AND games.deleted_at IS NULL
     WHERE playthrough_id IS NULL OR ${notInDeletedRun('state_changes')}
     ORDER BY changed_at, state_changes.rowid`,
  );

/** Every copy of every game, for lists that need them all at once. */
export const readCopies = async (sql: Sql): Promise<(Copy & { gameId: string })[]> => {
  const rows = await sql.all<CopyRow & { id: string; game_id: string }>(
    'SELECT * FROM editions WHERE deleted_at IS NULL ORDER BY created_at, id',
  );
  return rows.map((row) => ({ id: row.id, gameId: row.game_id, ...toCopy(row) }));
};

/** Everything the app can do with games. */
export function createGameRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;
  const { read, mustRead, insertCopy, updateCopy, add, edit, setLook, setStatus, undoState } =
    gameWriter(tools);

  /** Changes the cover, the banner or the spine. */
  async function setPictures(sql: Sql, id: string, change: Partial<GamePictures>) {
    const game = await mustRead(sql, id);
    const { cover, banner, spine } = { ...game, ...change };
    // What was cut from the old cover follows the new one.
    const old = photoIdOf(game.cover);
    const next = photoIdOf(cover);
    const follows = (use: 'banner' | 'spine') =>
      change[use] === undefined && old !== next && old === photoIdOf(game[use]);
    await sql.run(
      'UPDATE games SET cover = ?, banner = ?, spine = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      cover,
      follows('banner') ? null : banner,
      old && follows('spine') ? next && photoCode(next) : spine,
      now().toISOString(),
      id,
    );
  }

  const setCopyDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE editions SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Newest first, archived games included. The id breaks ties so the order never shuffles. */
    list: (): Promise<Game[]> => db.read(readGames),

    find: (id: string): Promise<Game | null> => db.read((sql) => read(sql, id)),

    /**
     * Adds the game with one edition. A playthrough waits for the first journal entry. One that is added
     * as Beaten was finished before, so Finished on stays empty.
     */
    add: (
      input: GameInput,
      status?: Partial<Pick<GameStatus, 'playState' | 'rating'>>,
      look?: GameLook,
    ): Promise<Game> =>
      db.transaction(async (sql) => {
        const game = await add(sql, input, look);
        return status ? setStatus(sql, game.id, status) : game;
      }),

    edit: (id: string, input: GameInput): Promise<Game> => db.transaction((sql) => edit(sql, id, input)),

    /** Codes from src/domain/pictures/picture.ts, or null for what the app picks. Changes only what is given. */
    setPictures: (id: string, change: Partial<GamePictures>): Promise<void> =>
      db.transaction((sql) => setPictures(sql, id, change)),

    /** Saves a photo and puts it on the game. The one before stays until the app starts again, for Undo. */
    setPhoto: (id: string, use: keyof GamePictures, photo: Photo): Promise<void> =>
      db.transaction(async (sql) => {
        const pictureId = newId();
        await sql.run(
          'INSERT INTO pictures (id, data, width, height, created_at) VALUES (?, ?, ?, ?, ?)',
          pictureId,
          photo.data,
          photo.width,
          photo.height,
          now().toISOString(),
        );
        await setPictures(sql, id, { [use]: photoCode(pictureId) });
      }),

    /** Every copy of a game, the one it shows first. */
    listCopies: (gameId: string): Promise<Copy[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<CopyRow & { id: string }>(
          'SELECT * FROM editions WHERE game_id = ? AND deleted_at IS NULL ORDER BY created_at, id',
          gameId,
        );
        return rows.map((row) => ({ id: row.id, ...toCopy(row) }));
      }),

    /** Without an id it adds another copy. */
    saveCopy: (gameId: string, id: string | null, input: Partial<CopyDetails>): Promise<string> =>
      db.transaction(async (sql) => {
        await mustRead(sql, gameId);
        const copy = parseCopy(input);
        if (!id) return insertCopy(sql, gameId, copy);
        await updateCopy(sql, id, copy);
        return id;
      }),

    removeCopy: (id: string) => setCopyDeleted(id, true),
    restoreCopy: (id: string) => setCopyDeleted(id, false),

    /** Adds the game to the end of Up Next, or takes it out. */
    setQueued: (id: string, queued: boolean): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          `UPDATE library_entries SET queue_position = ${
            queued ? '(SELECT coalesce(max(queue_position), 0) + 1 FROM library_entries)' : 'NULL'
          } WHERE game_id = ?`,
          id,
        ),
      ),

    /**
     * Puts Up Next in this order. Games that aren't listed leave it. Deleted and archived ones can't be
     * seen in it, so they keep their place for when they come back.
     */
    saveQueue: (gameIds: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const unseen = await sql.all<{ id: string; position: number }>(
          `SELECT game_id AS id, queue_position AS position FROM library_entries
           JOIN games ON games.id = game_id
           WHERE queue_position IS NOT NULL AND (games.deleted_at IS NOT NULL OR archived_at IS NOT NULL)`,
        );
        const kept = unseen.filter(({ id }) => !gameIds.includes(id));
        await sql.run(
          `UPDATE library_entries SET queue_position = NULL
           WHERE queue_position IS NOT NULL AND game_id NOT IN (SELECT value FROM json_each(?))`,
          JSON.stringify(kept.map(({ id }) => id)),
        );
        const taken = new Set(kept.map(({ position }) => position));
        let position = 0;
        for (const id of gameIds) {
          do position++;
          while (taken.has(position));
          await sql.run('UPDATE library_entries SET queue_position = ? WHERE game_id = ?', position, id);
        }
      }),

    /** Arranges the page of one game. Null goes back to the arrangement for every game. */
    setSections: (id: string, sections: string | null): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET sections = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          sections,
          now().toISOString(),
          id,
        ),
      ),

    /** The notes page of one game. Empty when nothing is on it. */
    findNotes: (id: string): Promise<string> =>
      db.read(async (sql) => {
        const row = await sql.first<{ notes: string | null }>(
          'SELECT notes FROM library_entries WHERE game_id = ?',
          id,
        );
        return row?.notes ?? '';
      }),

    /** Called for every letter, so no screen hears of it. */
    setNotes: (id: string, notes: string): Promise<void> =>
      db.quietTransaction((sql) =>
        sql.run(
          'UPDATE library_entries SET notes = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          notes || null,
          now().toISOString(),
          id,
        ),
      ),

    /** What the game is about. Empty when nothing is written. */
    findDescription: (id: string): Promise<string> =>
      db.read(async (sql) => {
        const row = await sql.first<{ description: string | null }>(
          'SELECT description FROM games WHERE id = ?',
          id,
        );
        return row?.description ?? '';
      }),

    /** The games that nothing says what they are about. */
    listUndescribed: (): Promise<string[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<{ id: string }>(
          'SELECT id FROM games WHERE description IS NULL AND deleted_at IS NULL',
        );
        return rows.map(({ id }) => id);
      }),

    /** Adds what the lookup knows. What is there already stays. */
    fillAbout: (
      id: string,
      about: Pick<Game, 'developer' | 'publisher' | 'players'> & { description: string | null },
    ): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          `UPDATE games SET description = coalesce(description, ?), developer = coalesce(developer, ?),
             publisher = coalesce(publisher, ?), players = coalesce(players, ?),
             updated_at = ?, version = version + 1
           WHERE id = ? AND deleted_at IS NULL`,
          about.description,
          about.developer,
          about.publisher,
          about.players,
          now().toISOString(),
          id,
        ),
      ),

    /** What the buttons do, one on each line. Empty when nothing is written. */
    findControls: (id: string): Promise<string> =>
      db.read(async (sql) => {
        const row = await sql.first<{ controls: string | null }>(
          'SELECT controls FROM library_entries WHERE game_id = ?',
          id,
        );
        return row?.controls ?? '';
      }),

    setControls: (id: string, controls: string): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET controls = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          controls.trim() || null,
          now().toISOString(),
          id,
        ),
      ),

    /** Where the page of one game gets its colors. Null follows the setting. */
    setPageColors: (id: string, colors: PageColors | null): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET page_colors = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          colors,
          now().toISOString(),
          id,
        ),
      ),

    /** Everything a layout changes at once, so one Undo takes all of it back. */
    setLook: (id: string, look: GameLook): Promise<void> => db.transaction((sql) => setLook(sql, id, look)),

    /** The tabs turned on or off for one game. Null leaves it to the genre. */
    setTabs: (id: string, tabs: string | null): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET tabs = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          tabs,
          now().toISOString(),
          id,
        ),
      ),

    /** The order of one game's tabs. Null is the usual one. */
    setTabOrder: (id: string, order: string | null): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET tab_order = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          order,
          now().toISOString(),
          id,
        ),
      ),

    /** What Focus Mode has for one game. Null is the usual. */
    setFocusTabs: (id: string, tabs: string | null): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE library_entries SET focus_tabs = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
          tabs,
          now().toISOString(),
          id,
        ),
      ),

    /** Which game this is in the lookup. */
    setLookup: (id: string, lookupId: string): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE games SET lookup_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          lookupId,
          now().toISOString(),
          id,
        ),
      ),

    /** Null when it is missing. */
    findPhoto: (pictureId: string): Promise<Photo | null> =>
      db.read((sql) => sql.first<Photo>('SELECT data, width, height FROM pictures WHERE id = ?', pictureId)),

    /** Changes only what is given. Marking a game beaten never touches Want to buy. */
    setStatus: (id: string, change: StatusChange): Promise<Game> =>
      db.transaction((sql) => setStatus(sql, id, change)),

    /** For Undo: takes the last change of play state back, with the day it filled in. */
    undoState: (id: string, before: PlayState): Promise<void> =>
      db.transaction((sql) => undoState(sql, id, before)),

    /** Every change of play state, oldest first, without deleted games and playthroughs. */
    listStateChanges: (): Promise<StateChange[]> => db.read(readStateChanges),

    /** Hides the game and everything written about it. `restore` brings it all back. */
    remove: (id: string): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now().toISOString();
        await sql.run(
          'UPDATE games SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          at,
          at,
          id,
        );
        await sql.run(
          'UPDATE plays SET ended_at = ?, updated_at = ?, version = version + 1 WHERE game_id = ? AND ended_at IS NULL',
          at,
          at,
          id,
        );
      }),

    restore: (id: string): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          'UPDATE games SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id = ?',
          now().toISOString(),
          id,
        ),
      ),

    /** Call this from the first journal action. Later calls return the same playthrough. */
    ensurePlaythrough: (gameId: string): Promise<Playthrough> =>
      db.transaction((sql) => ensurePlaythrough(sql, gameId, tools)),
  };
}

export type GameRepository = ReturnType<typeof createGameRepository>;
