/**
 * What of each table goes to the player's other devices, and how it is put together there.
 * docs/SYNC.md has the whole story.
 */

import type { Body, MergeRules } from '@/domain/sync/merge';

import { tables as savedTables, type Table } from './backup-check';
import type { Sql } from './database';
import { runColumns } from './playthroughs';
import { syncedSettings } from './settings';

/** Everything in a backup but the marks of this device's own Obsidian folder. Parents come before children. */
export const syncTables = savedTables.filter((table) => table !== 'kept_files');

/** A number that only counts saves, and what each device works out for itself. */
const leftOut: Partial<Record<Table, readonly string[]>> = {
  pictures: ['data', 'small', 'colors'],
  // The game says which one is current, so two devices can never make two of them current.
  playthroughs: ['is_current'],
};
const isLeftOut = (table: Table, column: string) =>
  column === 'version' || (leftOut[table]?.includes(column) ?? false);

/** Not a column. The playthrough that is open is said on the game. */
export const currentRun = 'current_run';

const aboutOne = ['person_id', 'place_id', 'entry_id'];
const rating = ['score', 'score_as'];

/** Anything not named here is put together value by value. */
const ownRules: Partial<Record<Table, MergeRules>> = {
  games: { words: ['title', 'official_title', 'description'] },
  library_entries: {
    together: [rating],
    words: ['notes', 'controls', 'review'],
    pages: ['notes', 'controls', 'review'],
  },
  playthroughs: { together: [rating], words: ['name', 'review'], pages: ['review'] },
  collections: { words: ['name'] },
  placements: { together: [['pose', 'position', 'apart']] },
  places: { words: ['name', 'aliases', 'notes'], pages: ['notes'] },
  people: {
    words: [
      'name',
      'official_name',
      'aliases',
      'description',
      'affiliation',
      'status',
      'first_met',
      'last_seen',
      'notes',
    ],
    pages: ['description', 'notes'],
  },
  own_tabs: { words: ['name'] },
  entries: {
    together: [
      ['kind', 'discovery_type', 'tab_id', 'parent_id'],
      ['done_at', 'finished_itself'],
      ['place', 'place_id'],
    ],
    // Two counts are never added up: nobody knows whether both devices counted the same thing.
    words: ['text', 'aliases', 'details', 'needs', 'clues', 'solution', 'count', 'unit', 'place'],
    pages: ['text', 'details', 'solution'],
  },
  reminders: { words: ['text'] },
  connections: { together: [['from_id', 'to_id']], words: ['label', 'notes'], pages: ['notes'] },
  boards: { together: [['x', 'y', 'zoom']] },
  board_cards: { together: [['x', 'y']] },
  thoughts: { words: ['text'], pages: ['text'] },
  photos: { together: [[...aboutOne, 'is_controls']], words: ['description'] },
  // Drawn on in two places at once, the note gets both.
  sketches: { together: [['drawing', 'preview']], twins: ['drawing'] },
  maps: {
    // All of these are counted in the same squares.
    together: [['picture_id', 'drawing', 'fog', 'canvas', 'here']],
    words: ['name'],
    twins: ['picture_id', 'drawing'],
  },
  pins: { together: [aboutOne, ['x', 'y', 'floor']] },
  achievements: { words: ['title', 'notes'], pages: ['notes'] },
  // Either a real day or a date in the story.
  events: { together: [['day', 'story_date']], words: ['title', 'story_date', 'notes'], pages: ['notes'] },
  reviews: { words: ['text'], pages: ['text'] },
  scripts: { words: ['name'] },
  script_parts: { words: ['title', 'text'], pages: ['text'] },
  sessions: {
    words: ['place', 'doing', 'next_step', 'accomplished', 'notes', 'save_slot'],
    pages: ['notes', 'accomplished'],
  },
  goings: { together: [['text', 'entry_id']], words: ['text'] },
  not_here: { together: [['item_id', 'entry_id', 'map_id', 'door']] },
  sittings: { together: [['session_id', 'ended_at']] },
  plays: {
    together: [
      ['started_at', 'ended_at', 'confirmed_at'],
      ['session_id', 'sitting_id'],
    ],
  },
  // A place only means something in the page it was made for, and a manual is a kind of guide.
  links: { together: [aboutOne, ['url', 'place'], ['kind', 'is_manual']], words: ['url', 'label'] },
};

const inOneGame = ['game_id', 'playthrough_id'];

/** How two versions of a row in this table are put together. */
export function rulesOf(table: Table, columns: readonly string[]): MergeRules {
  const rules = ownRules[table] ?? {};
  // A playthrough is always one of the same game.
  if (!inOneGame.every((name) => columns.includes(name))) return rules;
  return { ...rules, together: [inOneGame, ...(rules.together ?? [])] };
}

/** One table as the sync sees it. */
export type Shape = {
  table: Table;
  keys: string[];
  /** Everything else that travels. */
  columns: string[];
  /** What a column holds when nothing was said, by its name. Written as SQL. */
  usual: Map<string, string>;
  /** Selects `key` and `body`, ready to put `AND ...` behind. */
  select: string;
  rules: MergeRules;
};

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** Reads the shape from the journal itself, so a new column travels without a line here. */
async function readShape(sql: Sql, table: Table): Promise<Shape> {
  const all = await sql.all<{ name: string; dflt_value: string | null; pk: number }>(
    `PRAGMA table_info(${table})`,
  );
  const keys = all
    .filter(({ pk }) => pk > 0)
    .sort((one, other) => one.pk - other.pk)
    .map(({ name }) => name);
  const travels = all.filter(({ name, pk }) => pk === 0 && !isLeftOut(table, name));
  const usual = new Map(travels.flatMap(({ name, dflt_value: value }) => (value ? [[name, value]] : [])));
  const columns = travels.map(({ name }) => name);

  const orUsual = (value: string, column: string) =>
    usual.has(column) ? `nullif(${value}, ${usual.get(column)})` : value;
  const valueOf = (column: string) => {
    const own = `${table}.${column}`;
    if (!(runColumns as readonly string[]).includes(column)) return orUsual(own, column);
    // What the game says about the playthrough that is open travels with that playthrough.
    if (table === 'library_entries') return `CASE WHEN run.id IS NULL THEN ${orUsual(own, column)} END`;
    if (table === 'playthroughs') {
      const started = column === 'play_state' ? `nullif(game.play_state, 'notStarted')` : `game.${column}`;
      return `CASE ${table}.is_current WHEN 1 THEN ${orUsual(started, column)} ELSE ${orUsual(own, column)} END`;
    }
    return orUsual(own, column);
  };
  const parts = columns.map((column) => `${quote(column)}, ${valueOf(column)}`);
  let from: string = table;
  if (table === 'library_entries') {
    parts.push(`${quote(currentRun)}, run.id`);
    from += ` LEFT JOIN playthroughs AS run
      ON run.game_id = library_entries.game_id AND run.is_current = 1 AND run.deleted_at IS NULL`;
  }
  if (table === 'playthroughs')
    from += ' LEFT JOIN library_entries AS game ON game.game_id = playthroughs.game_id';
  const key =
    keys.length === 1
      ? `${table}.${keys[0]}`
      : `json_array(${keys.map((name) => `${table}.${name}`).join(', ')})`;
  const only = table === 'settings' ? `settings.key IN (${syncedSettings.map(quote).join(', ')})` : '1';
  return {
    table,
    keys,
    columns,
    usual,
    // The patch takes out what is empty.
    select: `SELECT ${key} AS key, json_patch('{}', json_object(${parts.join(', ')})) AS body FROM ${from} WHERE ${only}`,
    rules: rulesOf(table, columns),
  };
}

export async function readShapes(sql: Sql): Promise<Map<Table, Shape>> {
  const shapes = new Map<Table, Shape>();
  for (const table of syncTables) shapes.set(table, await readShape(sql, table));
  return shapes;
}

/** The values of the primary key, in order. */
export const keyValues = ({ keys }: Shape, key: string): (string | number)[] =>
  keys.length === 1 ? [key] : (JSON.parse(key) as (string | number)[]);

export const parseBody = (text: string | null): Body | null =>
  text === null ? null : (JSON.parse(text) as Body);
