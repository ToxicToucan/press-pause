/**
 * Everything deleted. Deleting only sets a date, so it can be undone. Rows go for good when the
 * player says so, here.
 */

import { inOrder } from '@/domain/basics/order';
import { toKind, wordsOf } from '@/domain/world/connection';
import { ValidationError } from '@/domain/basics/errors';
import { nameWhenHidden, type HideableKind } from '@/domain/journal/hidden';
import { siteOf } from '@/domain/journal/link';
import { unnamedSketch } from '@/domain/sketch/sketch';
import { titleOf as titleOfText } from '@/domain/writing/markdown';
import { runKinds, type RunKind } from '@/domain/games/playthrough';
import { noteSources } from '@/domain/writing/script';
import { trashKinds, type TrashItem, type TrashKind } from '@/domain/journal/trash';

import type { Database, Sql } from './database';
import { unusedPicture } from './games';
import type { RecordTools } from './record-tools';
import { inCurrentRun, notInDeletedRun } from './run-sql';
import { readHider } from './hidden';
import { dropOldMarker } from './maps';

const tableOf: Record<TrashKind, string> = {
  game: 'games',
  run: 'playthroughs',
  entry: 'entries',
  person: 'people',
  place: 'places',
  tab: 'own_tabs',
  session: 'sessions',
  photo: 'photos',
  sketch: 'sketches',
  map: 'maps',
  connection: 'connections',
  achievement: 'achievements',
  event: 'events',
  review: 'reviews',
  script: 'scripts',
  part: 'script_parts',
  link: 'links',
  collection: 'collections',
  copy: 'editions',
  thought: 'thoughts',
};

type TitleRow = {
  id: string;
  title: string | null;
  /** The part that hides the title. */
  part?: string;
  what: Parameters<typeof nameWhenHidden>[0] | null;
  run_kind?: string | null;
  game_title: string | null;
  /** The checklist it was a step of. */
  parent_id?: string | null;
  /** The note it was drawn for. */
  note_id?: string;
  /** From a playthrough that isn't the current one. */
  other_run?: number;
  deleted_at: string;
};

/** Of a game that is itself deleted, only the game is listed. It brings the rest along. */
const ofGame = (table: string, title: string, what = 'NULL', more = '0 AS other_run') =>
  `SELECT ${table}.id, ${title} AS title, ${what} AS what, ${more}, games.title AS game_title, ${table}.deleted_at
   FROM ${table} JOIN games ON games.id = ${table}.game_id AND games.deleted_at IS NULL
   WHERE ${table}.deleted_at IS NOT NULL`;

/** The same for what belongs to one playthrough. A deleted one brings all of it along too. */
const ofRun = (table: string, title: string, what = 'NULL', more = '') =>
  `${ofGame(table, title, what, `NOT ${inCurrentRun(table)} AS other_run${more}`)}
   AND (${table}.playthrough_id IS NULL OR ${notInDeletedRun(table)})`;

const loose = (table: string, title: string) =>
  `SELECT id, ${title} AS title, NULL AS what, NULL AS game_title, deleted_at FROM ${table} WHERE deleted_at IS NOT NULL`;

const queries: Record<TrashKind, string> = {
  game: loose('games', 'title'),
  run: ofGame('playthroughs', 'playthroughs.name', 'NULL', 'playthroughs.kind AS run_kind'),
  // A step goes with its checklist.
  entry: `${ofRun('entries', 'text', 'entries.kind', ', entries.parent_id')} AND NOT EXISTS (
    SELECT 1 FROM entries AS list WHERE list.id = entries.parent_id AND list.deleted_at IS NOT NULL
  )`,
  person: ofRun('people', 'name', 'people.kind'),
  place: ofRun('places', 'name'),
  tab: ofGame('own_tabs', 'name'),
  session: ofRun('sessions', 'NULL'),
  photo: ofRun('photos', 'photos.description'),
  // A drawing goes with its note.
  sketch: `SELECT sketches.id, entries.text AS title, entries.kind AS what, sketches.entry_id AS note_id,
      NOT ${inCurrentRun('entries')} AS other_run, games.title AS game_title, sketches.deleted_at
    FROM sketches JOIN games ON games.id = sketches.game_id AND games.deleted_at IS NULL
    JOIN entries ON entries.id = sketches.entry_id AND entries.deleted_at IS NULL
    WHERE sketches.deleted_at IS NOT NULL AND ${notInDeletedRun('entries')}`,
  map: ofRun('maps', 'name', "'map'"),
  connection: ofRun('connections', 'connections.id', "'connection'"),
  achievement: ofRun('achievements', 'achievements.title', "'achievement'"),
  event: ofRun('events', 'events.title', "'event'"),
  review: ofRun('reviews', 'reviews.text'),
  script: ofGame('scripts', 'scripts.name'),
  // A part goes with its script.
  part: `${ofGame('script_parts', 'script_parts.title')} AND script_parts.script_id IN (
    SELECT id FROM scripts WHERE deleted_at IS NULL
  )`,
  link: ofRun('links', 'coalesce(label, url)'),
  collection: loose('collections', 'name'),
  copy: ofGame('editions', "coalesce(platform, 'Copy')"),
  thought: loose('thoughts', 'text'),
};

/** The part of a record its title comes from. */
const titlePart: Partial<Record<TrashKind, string>> = {
  entry: 'text',
  person: 'name',
  place: 'name',
  map: 'name',
  achievement: 'title',
  event: 'title',
};

/** What is in Deleted, bringing it back, and erasing it for good. */
export function createTrashRepository(db: Database, { now }: RecordTools) {
  /** What a deleted thing is called, without telling a name that is hidden. */
  async function titleOf(
    sql: Sql,
    kind: TrashKind,
    row: TitleRow,
    hides: (kind: HideableKind, id: string, part: string) => boolean,
  ): Promise<string> {
    if (kind === 'run') return row.title ?? runKinds[(row.run_kind ?? 'first') as RunKind] ?? runKinds.first;
    if (row.other_run) return `${trashKinds[kind]} from another playthrough`;
    const label = async () =>
      (
        await sql.first<{ label: string | null }>(
          'SELECT label FROM hidden_parts WHERE record = ? AND record_id = ?',
          kind,
          row.id,
        )
      )?.label ?? null;
    if (kind === 'session') {
      const session = await sql.first<Record<string, string | null>>(
        `SELECT place, next_step AS nextStep, doing, accomplished, notes, save_slot AS saveSlot FROM sessions WHERE id = ?`,
        row.id,
      );
      const words = Object.entries(session ?? {}).find(([part, text]) => text && !hides(kind, row.id, part));
      return words?.[1] ?? nameWhenHidden('session', await label());
    }
    if (kind === 'connection') {
      const ends = (await sql.first<{
        from_id: string;
        to_id: string;
        kind: string;
        label: string | null;
      }>('SELECT from_id, to_id, kind, label FROM connections WHERE id = ?', row.id))!;
      const isQuiet = [ends.from_id, ends.to_id].some((id) => hides('person', id, 'connections'));
      return isQuiet || hides(kind, row.id, 'all') || hides(kind, row.id, 'label')
        ? nameWhenHidden('connection', await label())
        : wordsOf({ kind: toKind(ends.kind), label: ends.label });
    }
    if (kind === 'sketch') {
      const note = hides('entry', row.note_id!, 'text') ? null : titleOfText(row.title!);
      return !note || note === unnamedSketch ? trashKinds.sketch : `Drawing in “${note}”`;
    }
    if (kind === 'photo') {
      return hides(kind, row.id, 'description')
        ? ((await label()) ?? 'Hidden photo')
        : (row.title ?? 'Photo');
    }
    if (kind === 'link') {
      // The address can give away as much as the name does.
      if (hides(kind, row.id, 'url') || hides(kind, row.id, 'label')) {
        return nameWhenHidden('link', await label());
      }
      return row.title?.startsWith('http') ? siteOf(row.title) : row.title!;
    }
    const part = titlePart[kind];
    // A step says what its checklist hides, also once it was taken off it.
    const isHiddenStep = kind === 'entry' && row.parent_id && hides('entry', row.parent_id, 'steps');
    if (isHiddenStep || (part && hides(kind as HideableKind, row.id, part))) {
      return nameWhenHidden(row.what ?? 'place', await label());
    }
    return row.title!;
  }

  const bringBack = (sql: Sql, table: string, id: string) =>
    sql.run(
      `UPDATE ${table} SET deleted_at = NULL, updated_at = ?, version = version + 1
       WHERE id = ? AND deleted_at IS NOT NULL`,
      now().toISOString(),
      id,
    );

  /** Removes rows for good, along with what only makes sense with them. */
  async function eraseRow(sql: Sql, kind: TrashKind, id: string): Promise<void> {
    const run = (text: string) => sql.run(text, id);
    const forget = async (record: HideableKind, where: string) =>
      run(`DELETE FROM hidden_parts WHERE record = '${record}' AND record_id IN (${where})`);

    // The path of a file has names in it. The rest stays, so the file itself can still be found and go.
    await run(`UPDATE kept_files SET path = '' WHERE substr(page, instr(page, '/') + 1) IN (
      SELECT ?1 ${['entries', 'people', 'places', 'maps', 'scripts', 'script_parts']
        .map((table) => `UNION ALL SELECT id FROM ${table} WHERE game_id = ?1`)
        .join(' ')} UNION ALL SELECT id FROM script_parts WHERE script_id = ?1)`);
    if ((noteSources as readonly string[]).includes(kind)) {
      await run(`DELETE FROM script_notes WHERE source = '${kind}' AND source_id = ?`);
    }
    if (kind === 'part') await run('UPDATE script_notes SET part_id = NULL WHERE part_id = ?');
    if (kind === 'script') {
      const parts = await sql.all<{ id: string }>('SELECT id FROM script_parts WHERE script_id = ?', id);
      for (const part of parts) await eraseRow(sql, 'part', part.id);
    }
    if (kind === 'photo' || kind === 'link' || kind === 'achievement' || kind === 'event') {
      await forget(kind, '?');
    }
    if (kind === 'session') {
      await forget(kind, '?');
      // Its hours went when it was deleted. Without this they would count again.
      await run('DELETE FROM plays WHERE session_id = ?');
      await run('UPDATE sittings SET session_id = NULL WHERE session_id = ?');
      await run('DELETE FROM goings WHERE session_id = ?');
    }
    if (kind === 'entry' || kind === 'person' || kind === 'place') {
      await run(
        `DELETE FROM script_notes WHERE source = 'photo'
         AND source_id IN (SELECT id FROM photos WHERE ${kind}_id = ?)`,
      );
      for (const about of ['photo', 'link'] as const) {
        await forget(about, `SELECT id FROM ${about}s WHERE ${kind}_id = ?`);
        await run(`DELETE FROM ${about}s WHERE ${kind}_id = ?`);
      }
      await run(`DELETE FROM pins WHERE ${kind}_id = ?`);
      await forget(kind, '?');
    }
    if (kind === 'map') {
      await run('DELETE FROM pins WHERE map_id = ?');
      await run('DELETE FROM not_here WHERE map_id = ?');
      await forget(kind, '?');
    }
    if (kind === 'connection') {
      await run('DELETE FROM connection_entries WHERE connection_id = ?');
      await forget(kind, '?');
    }
    if (kind === 'entry') {
      await run('DELETE FROM sketches WHERE entry_id = ?');
      await run('DELETE FROM connection_entries WHERE entry_id = ?');
      const steps = await sql.all<{ id: string }>('SELECT id FROM entries WHERE parent_id = ?', id);
      for (const step of steps) await eraseRow(sql, 'entry', step.id);
      await run('DELETE FROM reminders WHERE entry_id = ?');
      await run('UPDATE achievements SET entry_id = NULL WHERE entry_id = ?');
      // Going nowhere now, and not back to where the player went before that.
      await run('UPDATE goings SET entry_id = NULL, session_id = NULL WHERE entry_id = ?');
      await run('DELETE FROM not_here WHERE ? IN (item_id, entry_id)');
      await run('UPDATE reminders SET todo_id = NULL WHERE todo_id = ?');
      await run('UPDATE entries SET source_id = NULL WHERE source_id = ?');
      await run('DELETE FROM entry_people WHERE entry_id = ?');
      await run('DELETE FROM entry_places WHERE entry_id = ?');
      await run('DELETE FROM sitting_goals WHERE entry_id = ?');
      await run('DELETE FROM entry_discoveries WHERE ? IN (entry_id, discovery_id)');
      // The inbox keeps the same words it was made from.
      await run('DELETE FROM thoughts WHERE entry_id = ?');
    }
    if (kind === 'person') {
      const theirs = await sql.all<{ id: string }>(
        'SELECT id FROM connections WHERE ? IN (from_id, to_id)',
        id,
      );
      for (const connection of theirs) await eraseRow(sql, 'connection', connection.id);
      await run('DELETE FROM board_cards WHERE person_id = ?');
      await run('DELETE FROM entry_people WHERE person_id = ?');
      await run('DELETE FROM memberships WHERE ? IN (person_id, group_id)');
    }
    if (kind === 'place') {
      // What was inside it moves up a level. What was written there stays, without the name as typed.
      await sql.run(
        'UPDATE places SET parent_id = (SELECT parent_id FROM places WHERE id = ?1) WHERE parent_id = ?1',
        id,
      );
      await run('UPDATE entries SET place_id = NULL, place = NULL WHERE place_id = ?');
      await run('DELETE FROM entry_places WHERE place_id = ?');
      await run('UPDATE people SET place_id = NULL WHERE place_id = ?');
    }
    if (kind === 'copy') {
      // A playthrough always belongs to a copy, so it moves to one that is left.
      const used = await sql.first<{ next: string | null }>(
        `SELECT (SELECT id FROM editions WHERE game_id = playthroughs.game_id AND id <> ?1
           ORDER BY deleted_at IS NOT NULL, created_at LIMIT 1) AS next
         FROM playthroughs WHERE edition_id = ?1`,
        id,
      );
      if (used && !used.next)
        throw new ValidationError('This is the only copy, so your notes still need it.');
      if (used) await sql.run('UPDATE playthroughs SET edition_id = ? WHERE edition_id = ?', used.next, id);
    }
    if (kind === 'run') {
      const parts = [
        ['link', 'links'],
        ['photo', 'photos'],
        ['map', 'maps'],
        ['achievement', 'achievements'],
        ['event', 'events'],
        ['connection', 'connections'],
        ['review', 'reviews'],
        ['session', 'sessions'],
        ['entry', 'entries'],
        ['person', 'people'],
        ['place', 'places'],
      ] as const;
      for (const [part, table] of parts) {
        const rows = await sql.all<{ id: string }>(`SELECT id FROM ${table} WHERE playthrough_id = ?`, id);
        for (const row of rows) await eraseRow(sql, part, row.id);
      }
      await run('DELETE FROM goings WHERE playthrough_id = ?');
      await run('DELETE FROM state_changes WHERE playthrough_id = ?');
      // It was finished all the same, so the level stays.
      await run('UPDATE finishes SET of_game = NULL, of_run = NULL, change_id = NULL WHERE of_run = ?');
      await run('DELETE FROM boards WHERE playthrough_id = ?');
      await run('DELETE FROM plays WHERE playthrough_id = ?');
      await run('DELETE FROM sittings WHERE playthrough_id = ?');
    }
    if (kind === 'tab') await run('UPDATE entries SET tab_id = NULL WHERE tab_id = ?');
    if (kind === 'collection') {
      await run('DELETE FROM collection_games WHERE collection_id = ?');
      await run("DELETE FROM placements WHERE shelf = 'in:' || ?");
    }
    if (kind === 'game') {
      await run('UPDATE finishes SET of_game = NULL, of_run = NULL, change_id = NULL WHERE of_game = ?');
      const entries = 'SELECT id FROM entries WHERE game_id = ?';
      await run('UPDATE entries SET source_id = NULL, parent_id = NULL WHERE game_id = ?');
      await run('UPDATE places SET parent_id = NULL WHERE game_id = ?');
      await run(`DELETE FROM reminders WHERE entry_id IN (${entries})`);
      await run(
        'DELETE FROM connection_entries WHERE connection_id IN (SELECT id FROM connections WHERE game_id = ?)',
      );
      await run('DELETE FROM board_cards WHERE board_id IN (SELECT id FROM boards WHERE game_id = ?)');
      for (const table of ['entry_people', 'entry_places', 'entry_discoveries', 'sitting_goals']) {
        await run(`DELETE FROM ${table} WHERE entry_id IN (${entries})`);
      }
      await run(`DELETE FROM thoughts WHERE entry_id IN (${entries})`);
      await run('DELETE FROM memberships WHERE person_id IN (SELECT id FROM people WHERE game_id = ?)');
      for (const table of [
        'hidden_parts',
        'script_notes',
        'script_parts',
        'scripts',
        'links',
        'photos',
        'sketches',
        'pins',
        'goings',
        'not_here',
        'maps',
        'achievements',
        'events',
        'connections',
        'boards',
        'reviews',
        'plays',
        'sittings',
        'sessions',
        'entries',
        'own_tabs',
        'people',
        'places',
        'state_changes',
        'played_months',
        'playthroughs',
        'library_entries',
        'collection_games',
        'placements',
        'editions',
      ]) {
        await run(`DELETE FROM ${table} WHERE game_id = ?`);
      }
    }
    // What two devices didn't agree on about it.
    await run('DELETE FROM kept_versions WHERE ? IN (record_id, of_game)');
    // Half-written changes hold the same words.
    await run('DELETE FROM drafts WHERE instr(key, ?) > 0');
    await run(`DELETE FROM ${tableOf[kind]} WHERE id = ?`);
  }

  /** Everything deleted. */
  async function list(sql: Sql): Promise<TrashItem[]> {
    const { hides } = await readHider(sql);
    const items: TrashItem[] = [];
    for (const kind of Object.keys(queries) as TrashKind[]) {
      for (const row of await sql.all<TitleRow>(queries[kind])) {
        items.push({
          kind,
          id: row.id,
          title: await titleOf(sql, kind, row, hides),
          gameTitle: row.game_title,
          deletedAt: row.deleted_at,
        });
      }
    }
    return items.sort((a, b) => inOrder(b.deletedAt, a.deletedAt) || inOrder(a.id, b.id));
  }

  /** Pictures only these used go too. An earlier cover stays, because that can still be undone. */
  async function erase(sql: Sql, items: Pick<TrashItem, 'kind' | 'id'>[]): Promise<void> {
    const loose = `SELECT id FROM pictures WHERE ${unusedPicture}`;
    const before = new Set((await sql.all<{ id: string }>(loose)).map(({ id }) => id));
    for (const { kind, id } of items) {
      const row = await sql.first<{ deleted_at: string | null }>(
        `SELECT deleted_at FROM ${tableOf[kind]} WHERE id = ?`,
        id,
      );
      // An earlier one in the list can have taken it along.
      if (!row) continue;
      if (!row.deleted_at) throw new ValidationError('That was brought back, so it stays.');
      await eraseRow(sql, kind, id);
    }
    for (const { id } of await sql.all<{ id: string }>(loose)) {
      if (!before.has(id)) await sql.run('DELETE FROM pictures WHERE id = ?', id);
    }
  }

  async function eraseForGood(work: (sql: Sql) => Promise<void>): Promise<void> {
    await db.transaction(work);
    // The write-ahead log still has the old pages until it is emptied.
    await db.configure('PRAGMA wal_checkpoint(TRUNCATE);');
  }

  return {
    /** Everything deleted, last deleted first. */
    list: (): Promise<TrashItem[]> => db.read(list),

    /** Brings back what it belongs to as well, so it doesn't return to nowhere. */
    restore: (kind: TrashKind, id: string): Promise<void> =>
      db.transaction(async (sql) => {
        if (kind === 'photo' || kind === 'link') {
          const owner = await sql.first<Record<'person_id' | 'place_id' | 'entry_id', string | null>>(
            `SELECT person_id, place_id, entry_id FROM ${tableOf[kind]} WHERE id = ?`,
            id,
          );
          if (owner?.person_id) await bringBack(sql, 'people', owner.person_id);
          if (owner?.place_id) await bringBack(sql, 'places', owner.place_id);
          if (owner?.entry_id) await bringBack(sql, 'entries', owner.entry_id);
        }
        if (kind === 'sketch') {
          const its = await sql.first<{ entry_id: string }>('SELECT entry_id FROM sketches WHERE id = ?', id);
          if (its) await bringBack(sql, 'entries', its.entry_id);
        }
        if (kind === 'link') {
          // Only one main wiki. Another may have taken its place.
          await sql.run(
            `UPDATE links SET is_main = 0 WHERE id = ?1 AND EXISTS (
               SELECT 1 FROM links AS other WHERE other.game_id = links.game_id AND other.is_main = 1
                 AND other.playthrough_id IS links.playthrough_id
                 AND other.deleted_at IS NULL AND other.id <> links.id
             )`,
            id,
          );
        }
        if (kind === 'map') await dropOldMarker(sql, id);
        if (kind === 'tab') {
          const twin = await sql.first(
            `SELECT 1 FROM own_tabs AS other JOIN own_tabs AS mine ON mine.id = ?
             WHERE other.deleted_at IS NULL AND other.game_id = mine.game_id
               AND lower(other.name) = lower(mine.name) AND other.id <> mine.id`,
            id,
          );
          if (twin)
            throw new ValidationError('This game has a tab with that name now. Rename that one first.');
        }
        if (kind === 'collection') {
          const twin = await sql.first(
            `SELECT 1 FROM collections AS other JOIN collections AS mine ON mine.id = ?
             WHERE other.deleted_at IS NULL AND lower(other.name) = lower(mine.name) AND other.id <> mine.id`,
            id,
          );
          if (twin)
            throw new ValidationError('You have a collection with that name now. Rename that one first.');
        }
        if (kind === 'connection') {
          const ends = await sql.first<{ from_id: string; to_id: string }>(
            'SELECT from_id, to_id FROM connections WHERE id = ?',
            id,
          );
          for (const personId of ends ? [ends.from_id, ends.to_id] : []) {
            await bringBack(sql, 'people', personId);
          }
        }
        await bringBack(sql, tableOf[kind], id);
      }),

    /** Gone for good. Only what was deleted before can be erased. */
    erase: (kind: TrashKind, id: string): Promise<void> => eraseForGood((sql) => erase(sql, [{ kind, id }])),

    /** Empties the list for good. */
    eraseAll: (): Promise<void> => eraseForGood(async (sql) => erase(sql, await list(sql))),
  };
}

export type TrashRepository = ReturnType<typeof createTrashRepository>;
