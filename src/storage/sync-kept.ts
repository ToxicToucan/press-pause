/**
 * Words that were written on two devices at once. One version is in the journal, and the other one
 * waits here until the player has looked at it.
 */

import { ValidationError } from '@/domain/basics/errors';
import type { HideableKind } from '@/domain/journal/hidden';
import { keptWords } from '@/domain/sync/kept';

import { tableOfHidden, type Table } from './backup-check';
import type { Database, Sql } from './database';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';
import { runColumns } from './playthroughs';

type KeptRow = {
  id: string;
  record: Table;
  record_id: string;
  part: string;
  value: string;
  of_game: string | null;
  was_hidden: number;
  updated_at: string;
};

export type KeptVersion = {
  id: string;
  /** The game it is about. */
  game: string | null;
  /** Which part of what, such as "Notes". */
  part: string;
  /** Null while something about it is hidden, or this page would give it away. */
  other: string | null;
  /** What the journal says now. */
  current: string | null;
  isHidden: boolean;
  /** The record was deleted for good, so there is nothing to put it back in. */
  isGone: boolean;
  /** Both can stand below each other. */
  fitsBoth: boolean;
};

export type KeptChoice = 'use' | 'both' | 'drop';

const longParts = ['notes', 'details', 'review', 'controls', 'description', 'solution', 'accomplished'];
const isLong = ({ record, part }: KeptRow) =>
  longParts.includes(part) ||
  (part === 'text' && ['reviews', 'script_parts', 'thoughts', 'entries'].includes(record));

/** Which row and column hold these words now. A review of the open playthrough is on the game. */
async function placeOf(sql: Sql, { record, record_id: id, part }: KeptRow) {
  if (record === 'playthroughs' && (runColumns as readonly string[]).includes(part)) {
    const run = await sql.first<{ game_id: string }>(
      'SELECT game_id FROM playthroughs WHERE id = ? AND is_current = 1',
      id,
    );
    if (run) return { table: 'library_entries', column: 'game_id', id: run.game_id };
  }
  return { table: record, column: record === 'library_entries' ? 'game_id' : 'id', id };
}

/**
 * The other version of what was changed on two devices at once. The sync picks one and keeps the other
 * here, until the player decides.
 */
export function createKeptVersions(db: Database, { now, newId }: Pick<RecordTools, 'now' | 'newId'>) {
  const find = (sql: Sql, id: string) => sql.first<KeptRow>('SELECT * FROM kept_versions WHERE id = ?', id);

  // What the journal has now in the place this version is for.
  async function readNow(sql: Sql, row: KeptRow) {
    const place = await placeOf(sql, row);
    // These were on a map that is gone, and can't be put back on a drawing.
    if (row.part === 'drawing') return { place, found: null };
    const found = await sql.first<{ value: string | number | null }>(
      `SELECT ${row.part} AS value FROM ${place.table} WHERE ${place.column} = ?`,
      place.id,
    );
    return { place, found };
  }

  // Writes a value there. The table and column come from a fixed list in the code, never from what a player
  // typed, so they can be part of the SQL.
  async function put(sql: Sql, row: KeptRow, value: string | number | null) {
    const { table, column, id } = await placeOf(sql, row);
    await sql.run(
      `UPDATE ${table} SET ${row.part} = ?, updated_at = ?, version = version + 1 WHERE ${column} = ?`,
      value,
      now().toISOString(),
      id,
    );
  }

  return {
    countKept: (): Promise<number> =>
      db.read(
        async (sql) =>
          (await sql.first<{ count: number }>('SELECT count(*) AS count FROM kept_versions'))!.count,
      ),

    /** Newest first. */
    kept: (): Promise<KeptVersion[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<KeptRow>('SELECT * FROM kept_versions ORDER BY updated_at DESC, id');
        const { hidesAny } = await hiddenIn(sql);
        const list: KeptVersion[] = [];
        for (const row of rows) {
          const { found } = await readNow(sql, row);
          const game = await sql.first<{ title: string }>(
            'SELECT title FROM games WHERE id = ? AND deleted_at IS NULL',
            row.of_game,
          );
          const isHidden = hidesAny(row.record, row.record_id) || (!found && row.was_hidden === 1);
          list.push({
            id: row.id,
            game: game?.title ?? null,
            part: keptWords.nameOf(row.record, row.part),
            other: isHidden ? null : keptWords.say(row.part, row.value),
            current: isHidden || !found ? null : keptWords.say(row.part, found.value),
            isHidden,
            isGone: !found,
            fitsBoth: Boolean(found?.value) && isLong(row),
          });
        }
        return list;
      }),

    /** Both versions of one with something hidden in it, for a player who asks to see them. */
    revealKept: (id: string): Promise<Pick<KeptVersion, 'other' | 'current'>> =>
      db.read(async (sql) => {
        const row = await find(sql, id);
        if (!row) return { other: null, current: null };
        const { found } = await readNow(sql, row);
        return {
          other: keptWords.say(row.part, row.value),
          current: found && keptWords.say(row.part, found.value),
        };
      }),

    /**
     * What the player decided. Words of something that is gone become a note without a game. Gives
     * back how to undo it.
     */
    settleKept: (id: string, choice: KeptChoice): Promise<() => Promise<void>> =>
      db.transaction(async (sql) => {
        const row = await find(sql, id);
        if (!row) throw new ValidationError('You already decided about this one.');
        const { found } = await readNow(sql, row);
        // Nothing is thrown away unasked: `drop` keeps what is there, `both` puts one under the other, and
        // anything else takes this version.
        let thought: string | null = null;
        if (choice !== 'drop') {
          if (!found) {
            thought = newId();
            const at = now().toISOString();
            await sql.run(
              'INSERT INTO thoughts (id, text, created_at, updated_at) VALUES (?, ?, ?, ?)',
              thought,
              keptWords.say(row.part, row.value),
              at,
              at,
            );
          } else if (choice === 'both') await put(sql, row, `${found.value}\n\n${row.value}`);
          else await put(sql, row, typeof found.value === 'number' ? Number(row.value) : row.value);
        }
        await sql.run('DELETE FROM kept_versions WHERE id = ?', id);
        return () =>
          db.transaction(async (undo) => {
            if (thought) await undo.run('DELETE FROM thoughts WHERE id = ?', thought);
            else if (found && choice !== 'drop') await put(undo, row, found.value);
            await undo.run(
              `INSERT OR IGNORE INTO kept_versions (id, record, record_id, part, value, of_game, was_hidden, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              row.id,
              row.record,
              row.record_id,
              row.part,
              row.value,
              row.of_game,
              row.was_hidden,
              row.updated_at,
            );
          });
      }),
  };
}

/** Any hidden part is reason enough: a name can stand in the notes, and the notes can tell on the name. */
async function hiddenIn(sql: Sql) {
  const hider = await readHider(sql);
  const kindOf = new Map(Object.entries(tableOfHidden).map(([kind, table]) => [table, kind as HideableKind]));
  return {
    hidesAny: (table: Table, id: string) => {
      const kind = kindOf.get(table);
      return kind !== undefined && hider.hidesAny(kind, id);
    },
  };
}
