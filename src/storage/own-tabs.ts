/** Tabs the player made for one game. */

import { ValidationError } from '@/domain/basics/errors';
import { parseTabName, type OwnTab, type OwnTabDetails } from '@/domain/games/own-tab';
import { tabs } from '@/domain/games/tabs';

import type { Database, Sql } from './database';
import type { RecordTools } from './record-tools';

/** Refuses a tab that is deleted or belongs to another game. */
export async function checkOwnTab(sql: Sql, gameId: string, id: string | null): Promise<void> {
  if (!id) return;
  const found = await sql.first(
    'SELECT 1 FROM own_tabs WHERE id = ? AND game_id = ? AND deleted_at IS NULL',
    id,
    gameId,
  );
  if (!found) throw new ValidationError('The tab picked here is no longer in this game.');
}

/** Everything the app can do with the player's own tabs. */
export function createOwnTabRepository(db: Database, { now, newId }: RecordTools) {
  /** Refuses a name another tab of the game has. */
  async function checkName(sql: Sql, gameId: string, typed: string, id: string | null): Promise<string> {
    const name = parseTabName(typed);
    const others = await sql.all<{ id: string; name: string }>(
      'SELECT id, name FROM own_tabs WHERE game_id = ? AND deleted_at IS NULL',
      gameId,
    );
    const taken = [
      // Script is only there for someone who writes them, so its name stays free.
      ...Object.entries(tabs).flatMap(([tab, label]) =>
        tab === 'script' ? [] : [{ id: null, name: label }],
      ),
      ...others.filter((other) => other.id !== id),
    ];
    if (taken.some((other) => other.name.toLowerCase() === name.toLowerCase())) {
      throw new ValidationError(`This game already has a tab called ${name}.`);
    }
    return name;
  }

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE own_tabs SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    list: (gameId: string): Promise<OwnTab[]> =>
      db.read((sql) =>
        sql.all<OwnTab>(
          `SELECT id, name, emoji FROM own_tabs WHERE game_id = ? AND deleted_at IS NULL
           ORDER BY created_at, id`,
          gameId,
        ),
      ),

    /** Tabs made for other games, newest first, to use again. */
    fromOtherGames: (gameId: string): Promise<OwnTabDetails[]> =>
      db.read((sql) =>
        sql.all<OwnTabDetails>(
          `SELECT name, emoji FROM own_tabs
           WHERE deleted_at IS NULL AND game_id IN (SELECT id FROM games WHERE deleted_at IS NULL)
             AND lower(name) NOT IN (
               SELECT lower(name) FROM own_tabs WHERE game_id = ? AND deleted_at IS NULL
             )
           GROUP BY lower(name) ORDER BY max(created_at) DESC LIMIT 8`,
          gameId,
        ),
      ),

    /** Without an id it makes a new one. */
    save: (gameId: string, id: string | null, { name: typed, emoji }: OwnTabDetails): Promise<string> =>
      db.transaction(async (sql) => {
        const name = await checkName(sql, gameId, typed, id);
        const at = now().toISOString();
        if (id) {
          await sql.run(
            `UPDATE own_tabs SET name = ?, emoji = ?, updated_at = ?, version = version + 1
             WHERE id = ? AND game_id = ?`,
            name,
            emoji,
            at,
            id,
            gameId,
          );
          return id;
        }
        const added = newId();
        await sql.run(
          `INSERT INTO own_tabs (id, game_id, name, emoji, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
          added,
          gameId,
          name,
          emoji,
          at,
          at,
        );
        return added;
      }),

    /** What was filed in it stays in the journal, and goes back when the tab is restored. */
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type OwnTabRepository = ReturnType<typeof createOwnTabRepository>;
