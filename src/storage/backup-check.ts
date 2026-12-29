/**
 * Which tables a backup has and in what order, and a check for rows that point at nothing.
 * backup.ts uses both before a file is trusted.
 */

import { readSheet } from '@/domain/maps/map';
import { photoIdOf } from '@/domain/pictures/picture';

import type { SqlValue } from './database';
import { migrations } from './migrations';

/** Parents before children, so links are valid as rows go in. Drafts are never in a file that is shared. */
export const tables = [
  'pictures',
  'games',
  'editions',
  'library_entries',
  'collections',
  'collection_games',
  'placements',
  'playthroughs',
  'state_changes',
  'played_months',
  'places',
  'people',
  'memberships',
  'own_tabs',
  'entries',
  'entry_people',
  'entry_places',
  'entry_discoveries',
  'reminders',
  'connections',
  'connection_entries',
  'boards',
  'board_cards',
  'thoughts',
  'photos',
  'sketches',
  'maps',
  'pins',
  'achievements',
  'events',
  'reviews',
  'scripts',
  'script_parts',
  'script_notes',
  'sessions',
  'goings',
  'not_here',
  'sittings',
  'sitting_goals',
  'plays',
  'links',
  'hidden_parts',
  'finishes',
  'badges',
  'kept_files',
  'kept_versions',
  'settings',
] as const;
export type Table = (typeof tables)[number];
export type Row = Record<string, SqlValue>;
export type Rows = Record<Table, Row[]>;

/** The first journal format that could be backed up. */
export const firstSchema = 6;

/** The journal format each table came with. Every version of the app has put all of its tables in a backup. */
const since = new Map(
  migrations.flatMap((step, index) =>
    [...step.matchAll(/CREATE TABLE (\w+)/g)].map(([, name]) => [name, index + 1] as const),
  ),
);
export const isInFormat = (table: Table, schema: number) => (since.get(table) ?? 1) <= schema;

/** What points at what, by the column that does. SQLite checks that it is there, but not that it's in the same game. */
export const pointers: readonly (readonly [Table, string, Table])[] = [
  ...tables
    .filter((table) => table !== 'playthroughs')
    .map((table) => [table, 'playthrough_id', 'playthroughs'] as const),
  ['places', 'parent_id', 'places'],
  ['people', 'place_id', 'places'],
  ['entries', 'place_id', 'places'],
  ['entries', 'tab_id', 'own_tabs'],
  ['entries', 'source_id', 'entries'],
  ['entries', 'parent_id', 'entries'],
  ['connections', 'from_id', 'people'],
  ['connections', 'to_id', 'people'],
  ...(['photos', 'links'] as const).flatMap(
    (table) =>
      [
        [table, 'person_id', 'people'],
        [table, 'place_id', 'places'],
        [table, 'entry_id', 'entries'],
      ] as const,
  ),
  ['sketches', 'entry_id', 'entries'],
  ['pins', 'map_id', 'maps'],
  ['pins', 'place_id', 'places'],
  ['pins', 'entry_id', 'entries'],
  ['pins', 'person_id', 'people'],
  ['achievements', 'entry_id', 'entries'],
  ['goings', 'entry_id', 'entries'],
  ['goings', 'session_id', 'sessions'],
  ['not_here', 'item_id', 'entries'],
  ['not_here', 'entry_id', 'entries'],
  ['not_here', 'map_id', 'maps'],
  ['script_parts', 'script_id', 'scripts'],
  ['script_notes', 'part_id', 'script_parts'],
  ['sittings', 'session_id', 'sessions'],
  ['plays', 'session_id', 'sessions'],
  ['plays', 'sitting_id', 'sittings'],
];

/** What has to be there, whichever game it's in. */
const needs: readonly (readonly [Table, string, Table])[] = [
  ...tables.map((table) => [table, 'game_id', 'games'] as const),
  ['playthroughs', 'edition_id', 'editions'],
  ['collection_games', 'collection_id', 'collections'],
  ['thoughts', 'entry_id', 'entries'],
];

/** Tables that only tie two things together. */
export const pairs: readonly (readonly [Table, readonly [string, Table], readonly [string, Table]])[] = [
  ['memberships', ['group_id', 'people'], ['person_id', 'people']],
  ['entry_people', ['entry_id', 'entries'], ['person_id', 'people']],
  ['entry_places', ['entry_id', 'entries'], ['place_id', 'places']],
  ['entry_discoveries', ['entry_id', 'entries'], ['discovery_id', 'entries']],
  ['reminders', ['entry_id', 'entries'], ['todo_id', 'entries']],
  ['connection_entries', ['connection_id', 'connections'], ['entry_id', 'entries']],
  ['board_cards', ['board_id', 'boards'], ['person_id', 'people']],
  ['sitting_goals', ['sitting_id', 'sittings'], ['entry_id', 'entries']],
];

/** Which table holds each kind of thing the player can hide. */
export const tableOfHidden: Record<string, Table> = {
  entry: 'entries',
  person: 'people',
  place: 'places',
  session: 'sessions',
  photo: 'photos',
  map: 'maps',
  connection: 'connections',
  achievement: 'achievements',
  event: 'events',
  link: 'links',
};

/** Which table holds each kind of thing that can be used in a script. */
const tableOfSource: Record<string, Table> = {
  entry: 'entries',
  person: 'people',
  place: 'places',
  session: 'sessions',
  review: 'reviews',
  photo: 'photos',
};

/**
 * What is wrong with a journal that SQLite can't see by itself. `missing` is something that should be
 * there and isn't, such as the picture of a map. `mixed` ties two games together, which could show
 * something in one that was hidden in the other.
 */
export function flawsIn(rows: Rows): { missing: string[]; mixed: string[] } {
  const missing: string[] = [];
  const mixed: string[] = [];
  const found = new Map<Table, Map<SqlValue, Row>>();
  const find = (table: Table, id: SqlValue) => {
    let known = found.get(table);
    if (!known) found.set(table, (known = new Map(rows[table].map((row) => [row.id, row]))));
    return known.get(id);
  };

  const needsPicture = (table: Table, row: Row, id: string | null) => {
    // An early version dropped the picture of a deleted photo and kept the rest.
    if (row.deleted_at || id === null || (typeof id === 'string' && readSheet(id))) return;
    if (!find('pictures', id)) missing.push(`${table}/${row.id}/picture`);
  };
  const codeOf = (code: SqlValue | undefined) => photoIdOf(typeof code === 'string' ? code : null);
  for (const row of rows.games) {
    needsPicture('games', row, codeOf(row.cover));
    needsPicture('games', row, codeOf(row.banner));
    needsPicture('games', row, codeOf(row.spine));
  }
  for (const row of rows.people) needsPicture('people', row, codeOf(row.portrait));
  for (const row of rows.photos) needsPicture('photos', row, String(row.picture_id));
  for (const row of rows.maps) needsPicture('maps', row, String(row.picture_id));

  // Without this row a game shows nowhere.
  const inLibrary = new Set(rows.library_entries.map((row) => row.game_id));
  for (const { id } of rows.games) if (!inLibrary.has(id)) missing.push(`games/${id}/library`);

  const name = (row: Row) => row.id ?? row.record_id ?? row.game_id;
  for (const [table, column, target] of [...needs, ...pointers]) {
    for (const row of rows[table]) {
      const id = row[column] ?? null;
      if (id !== null && !find(target, id)) missing.push(`${table}/${name(row)}/${column}`);
    }
  }
  for (const [table, column, target] of pointers) {
    for (const row of rows[table]) {
      const other = find(target, row[column] ?? null);
      if (other && other.game_id !== row.game_id) mixed.push(`${table}/${name(row)}/${column}`);
    }
  }
  for (const [table, ...ends] of pairs) {
    for (const row of rows[table]) {
      const both = ends.map(([column]) => row[column]).join('+');
      const games = ends.flatMap(([column, target]) => {
        const id = row[column] ?? null;
        if (id === null) return [];
        const other = find(target, id);
        if (!other) missing.push(`${table}/${both}/${column}`);
        return other ? [other.game_id] : [];
      });
      if (new Set(games).size > 1) mixed.push(`${table}/${both}`);
    }
  }
  for (const { record, record_id: id, game_id: game } of rows.hidden_parts) {
    const table = tableOfHidden[String(record)];
    const other = table && find(table, id);
    if (other && other.game_id !== game) mixed.push(`hidden_parts/${record}/${id}`);
  }
  for (const { id, source, source_id: from, game_id: game } of rows.script_notes) {
    const table = tableOfSource[String(source)];
    const other = table && find(table, from);
    if (other ? other.game_id !== game : source === 'game' && from !== game) {
      mixed.push(`script_notes/${id}/source_id`);
    }
  }
  return { missing, mixed };
}
