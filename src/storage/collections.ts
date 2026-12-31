/** Collections: lists of games the player named. */

import { parseCollectionName, type Collection } from '@/domain/games/collection';
import { ValidationError } from '@/domain/basics/errors';

import type { Database, Sql } from './database';
import type { RecordTools } from './record-tools';

/** Everything the app can do with collections. */
export function createCollectionRepository(db: Database, { now, newId }: RecordTools) {
  async function checkName(sql: Sql, typed: string, id: string | null): Promise<string> {
    const name = parseCollectionName(typed);
    const others = await sql.all<{ id: string; name: string }>(
      'SELECT id, name FROM collections WHERE deleted_at IS NULL',
    );
    if (others.some((other) => other.id !== id && other.name.toLowerCase() === name.toLowerCase())) {
      throw new ValidationError('You already have a collection with that name.');
    }
    return name;
  }

  async function setGames(sql: Sql, id: string, gameIds: string[]) {
    // A deleted game keeps its place, so restoring it brings that back too.
    await sql.run(
      `DELETE FROM collection_games WHERE collection_id = ?
       AND game_id IN (SELECT id FROM games WHERE deleted_at IS NULL)`,
      id,
    );
    for (const gameId of new Set(gameIds)) {
      await sql.run('INSERT INTO collection_games (collection_id, game_id) VALUES (?, ?)', id, gameId);
    }
  }

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE collections SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    list: (): Promise<Collection[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<Omit<Collection, 'gameIds'>>(
          `SELECT id, name, emoji FROM collections WHERE deleted_at IS NULL
           ORDER BY position IS NULL, position, name COLLATE NOCASE, id`,
        );
        const games = await sql.all<{ collection_id: string; game_id: string }>(
          `SELECT collection_games.* FROM collection_games
           JOIN games ON games.id = game_id AND games.deleted_at IS NULL`,
        );
        return rows.map((row) => ({
          ...row,
          gameIds: games.filter((game) => game.collection_id === row.id).map((game) => game.game_id),
        }));
      }),

    /** Saves the name and every game in one go. Without an id it makes a new one. Without an emoji it keeps its own. */
    save: (
      id: string | null,
      input: { name: string; emoji?: string | null; gameIds: string[] },
    ): Promise<string> =>
      db.transaction(async (sql) => {
        const name = await checkName(sql, input.name, id);
        const at = now().toISOString();
        const savedId = id ?? newId();
        if (id) {
          await sql.run(
            'UPDATE collections SET name = ?, updated_at = ?, version = version + 1 WHERE id = ?',
            name,
            at,
            id,
          );
        } else {
          await sql.run(
            'INSERT INTO collections (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
            savedId,
            name,
            at,
            at,
          );
        }
        if (input.emoji !== undefined) {
          await sql.run('UPDATE collections SET emoji = ? WHERE id = ?', input.emoji || null, savedId);
        }
        await setGames(sql, savedId, input.gameIds);
        return savedId;
      }),

    /** Puts one game in, or takes it out. */
    toggle: (id: string, gameId: string, isIn: boolean): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          isIn
            ? 'INSERT OR IGNORE INTO collection_games (collection_id, game_id) VALUES (?, ?)'
            : 'DELETE FROM collection_games WHERE collection_id = ? AND game_id = ?',
          id,
          gameId,
        ),
      ),

    /** Puts them in this order. One that isn't listed comes after them, by name. */
    arrange: (ids: string[]): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run('UPDATE collections SET position = NULL WHERE position IS NOT NULL');
        for (const [index, id] of ids.entries()) {
          await sql.run('UPDATE collections SET position = ? WHERE id = ?', index + 1, id);
        }
      }),

    /** The games stay in the library. */
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type CollectionRepository = ReturnType<typeof createCollectionRepository>;
