/** Drawings in the journal. Each one belongs to a note, and goes and comes back with it. */

import { parseEntryText } from '@/domain/journal/entry';
import {
  readSketch,
  unnamedSketch,
  writeSketch,
  type NoteSketch,
  type SavedSketch,
  type Sketch,
} from '@/domain/sketch/sketch';
import { previewOf } from '@/domain/sketch/view';

import type { Database, Sql } from './database';
import type { EntryRepository } from './entries';
import type { RecordTools } from './record-tools';
import { inCurrentRun } from './run-sql';
import { readHider } from './hidden';

/** Where a new drawing goes. Without a note it gets one of its own, filed the way `note` says. */
export type SketchPlace = {
  gameId: string;
  entryId: string | null;
  note?: Partial<Pick<Parameters<EntryRepository['addIn']>[1], 'personIds' | 'placeId' | 'tabId'>>;
};

const isThere = `sketches.deleted_at IS NULL AND EXISTS (
  SELECT 1 FROM entries WHERE entries.id = sketches.entry_id AND entries.deleted_at IS NULL)`;

/** Everything the app can do with drawings. */
export function createSketchRepository(
  db: Database,
  { now, newId }: RecordTools,
  entries: Pick<EntryRepository, 'addIn'>,
) {
  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE sketches SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  /** `was` is the name it has now. A note that was called something else since then keeps that. */
  const rename = (sql: Sql, entryId: string, was: string, text: string) =>
    // The first name it gets is the one it was first written as.
    sql.run(
      `UPDATE entries SET original_text = CASE original_text WHEN ?1 THEN ?2 ELSE original_text END,
         text = ?2, updated_at = ?3, version = version + 1 WHERE id = ?4 AND text = ?1`,
      was,
      text,
      now().toISOString(),
      entryId,
    );

  return {
    /** Every drawing of a game, small, oldest first. Those of a note with anything hidden are left out. */
    list: (gameId: string): Promise<(NoteSketch & { updatedAt: string })[]> =>
      db.read(async (sql) => {
        const { hidesAny } = await readHider(sql, gameId);
        const rows = await sql.all<{ id: string; entryId: string; updatedAt: string; preview: string }>(
          `SELECT sketches.id, sketches.entry_id AS entryId, sketches.updated_at AS updatedAt,
             sketches.preview FROM sketches
           JOIN entries ON entries.id = sketches.entry_id AND entries.deleted_at IS NULL
             AND ${inCurrentRun('entries')}
           WHERE sketches.deleted_at IS NULL AND sketches.game_id = ? ORDER BY sketches.created_at, sketches.id`,
          gameId,
        );
        return rows
          .filter(({ entryId }) => !hidesAny('entry', entryId))
          .map(({ preview, ...row }) => ({ ...row, sketch: readSketch(preview) }));
      }),

    /** The whole drawings of one note, once nothing about it is hidden or the player asked to see it. */
    reveal: (entryId: string): Promise<NoteSketch[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<{ id: string; drawing: string }>(
          `SELECT id, drawing FROM sketches WHERE ${isThere} AND entry_id = ? ORDER BY created_at, id`,
          entryId,
        );
        return rows.map(({ id, drawing }) => ({ id, entryId, sketch: readSketch(drawing) }));
      }),

    /** One drawing to go on with. */
    find: (id: string): Promise<SavedSketch | null> =>
      db.read(async (sql) => {
        const row = await sql.first<{ gameId: string; entryId: string; drawing: string }>(
          `SELECT game_id AS gameId, entry_id AS entryId, drawing FROM sketches WHERE ${isThere} AND id = ?`,
          id,
        );
        return row && { id, gameId: row.gameId, entryId: row.entryId, sketch: readSketch(row.drawing) };
      }),

    /** Quiet, because the pages behind it only have to know once the player is done. */
    start: (place: SketchPlace, sketch: Sketch): Promise<{ id: string; entryId: string }> =>
      db.quietTransaction(async (sql) => {
        const { gameId, note } = place;
        const drawing = writeSketch(sketch);
        const entryId =
          place.entryId ??
          (await entries.addIn(sql, { ...note, gameId, kind: 'note', text: unnamedSketch })).id;
        const id = newId();
        const at = now().toISOString();
        // The game comes from the note, so a drawing can never be in another one.
        await sql.run(
          `INSERT INTO sketches (id, game_id, entry_id, drawing, preview, created_at, updated_at)
           SELECT ?1, game_id, id, ?2, ?3, ?4, ?4 FROM entries WHERE id = ?5`,
          id,
          drawing,
          writeSketch(previewOf(sketch)),
          at,
          entryId,
        );
        return { id, entryId };
      }),

    /** Saves the drawing as it is now, each time the pen lifts. */
    draw: (id: string, sketch: Sketch): Promise<void> => {
      const drawing = writeSketch(sketch);
      return db.quietTransaction((sql) =>
        sql.run(
          'UPDATE sketches SET drawing = ?, preview = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          drawing,
          writeSketch(previewOf(sketch)),
          now().toISOString(),
          id,
        ),
      );
    },

    /** Quiet, for a name that is only half typed when the player leaves the app. Gives the name it has now. */
    name: (id: string, was: string, name: string): Promise<string> =>
      db.quietTransaction(async (sql) => {
        const row = await sql.first<{ entry_id: string }>('SELECT entry_id FROM sketches WHERE id = ?', id);
        if (!row || !name.trim()) return was;
        const text = parseEntryText(name);
        if (text !== was) await rename(sql, row.entry_id, was, text);
        return text;
      }),

    /**
     * The player is done, and every page may know. `name` is for a note that has none yet. A drawing that is
     * new and has nothing on it goes. `isOwnNote` says that it made its note, which then goes too. `was` is what `name` gave it before.
     */
    finish: (
      id: string,
      {
        name,
        isNew,
        isOwnNote,
        was = unnamedSketch,
      }: { name: string; isNew: boolean; isOwnNote: boolean; was?: string },
    ): Promise<void> =>
      db.transaction(async (sql) => {
        const row = await sql.first<{ entry_id: string; drawing: string }>(
          'SELECT entry_id, drawing FROM sketches WHERE id = ?',
          id,
        );
        if (!row) return;
        const { entry_id: entryId } = row;
        const isEmpty = isNew && readSketch(row.drawing).strokes.length === 0;
        if (isEmpty) await sql.run('DELETE FROM sketches WHERE id = ?', id);
        if (name.trim()) await rename(sql, entryId, was, parseEntryText(name));
        else if (isEmpty && isOwnNote) {
          await sql.run('DELETE FROM entry_people WHERE entry_id = ?', entryId);
          await sql.run('DELETE FROM entries WHERE id = ?', entryId);
        }
      }),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type SketchRepository = ReturnType<typeof createSketchRepository>;
