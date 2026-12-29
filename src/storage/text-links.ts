/** When a character, place or note gets a new name, the `[[links]]` to it in the player's text follow. */

import { canLinkTo, renameLinks, sameName, titleOf } from '@/domain/writing/markdown';

import type { Sql } from './database';

/** Where the player's Markdown is, besides the free page of a game. */
const texts = {
  entries: ['text', 'details', 'needs', 'clues', 'solution'],
  people: ['notes', 'description'],
  places: ['notes'],
} as const;

type Row = { id: string; [column: string]: string | null };

/**
 * Takes the [[links]] in a game along when what they go to gets another name. Something else that still
 * has the old name keeps them.
 */
export async function followRename(
  sql: Sql,
  gameId: string,
  before: string,
  after: string,
  at: string,
): Promise<void> {
  if (sameName(before) === sameName(after) || !canLinkTo(before) || !canLinkTo(after)) return;
  const run = `game_id = ?1 AND deleted_at IS NULL
    AND playthrough_id = (SELECT id FROM playthroughs WHERE game_id = ?1 AND is_current = 1 AND deleted_at IS NULL)`;
  const names = await sql.all<{ name: string }>(
    `SELECT name FROM people WHERE ${run} UNION ALL SELECT name FROM places WHERE ${run}
     UNION ALL SELECT text AS name FROM entries WHERE ${run} AND parent_id IS NULL`,
    gameId,
  );
  if (names.some(({ name }) => sameName(titleOf(name)) === sameName(before))) return;
  for (const [table, columns] of Object.entries(texts)) {
    const rows = await sql.all<Row>(
      `SELECT id, ${columns.join(', ')} FROM ${table} WHERE ${run}
       AND (${columns.map((column) => `instr(${column}, '[[') > 0`).join(' OR ')})`,
      gameId,
    );
    for (const row of rows) {
      const next = columns.map((column) => {
        const text = row[column];
        if (text === null) return null;
        // Clues are saved as JSON, whose quotes a name can have too.
        return column === 'clues'
          ? JSON.stringify(
              (JSON.parse(text) as { text: string }[]).map((clue) => ({
                ...clue,
                text: renameLinks(clue.text, before, after),
              })),
            )
          : renameLinks(text, before, after);
      });
      if (columns.every((column, index) => row[column] === next[index])) continue;
      await sql.run(
        `UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(', ')}, updated_at = ?,
           version = version + 1 WHERE id = ?`,
        ...next,
        at,
        row.id,
      );
    }
  }
  // A script belongs to the game, whichever playthrough is on.
  const parts = await sql.all<{ id: string; text: string }>(
    `SELECT id, text FROM script_parts WHERE game_id = ? AND deleted_at IS NULL AND instr(text, '[[') > 0`,
    gameId,
  );
  for (const { id, text } of parts) {
    const next = renameLinks(text, before, after);
    if (next === text) continue;
    await sql.run(
      'UPDATE script_parts SET text = ?, updated_at = ?, version = version + 1 WHERE id = ?',
      next,
      at,
      id,
    );
  }
  const page = await sql.first<{ notes: string | null }>(
    'SELECT notes FROM library_entries WHERE game_id = ?',
    gameId,
  );
  const notes = page?.notes && renameLinks(page.notes, before, after);
  if (notes && notes !== page.notes) {
    await sql.run(
      'UPDATE library_entries SET notes = ?, updated_at = ?, version = version + 1 WHERE game_id = ?',
      notes,
      at,
      gameId,
    );
  }
}
