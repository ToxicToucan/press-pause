/** Which way a game stands in the bookcase, and what is on top of what. */

import type { LibraryFilter } from '@/domain/games/library';
import { toPose, type Placement, type Pose } from '@/domain/shelves/shelf';

import type { Database } from './database';
import type { RecordTools } from './record-tools';

/**
 * How games stand on the shelves, and nothing about which games are on them: that is their play state,
 * `collection_games` and so on. A row for a game that left its shelf stays, so it stands the same way
 * when it comes back.
 */
export function createShelfRepository(db: Database, { now }: Pick<RecordTools, 'now'>) {
  return {
    /** Only what isn't a cover in the usual order. */
    list: (): Promise<Placement[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<{
          shelf: string;
          id: string;
          pose: string | null;
          position: number | null;
          apart: number | null;
        }>(
          `SELECT shelf, game_id AS id, pose, position, apart FROM placements
           JOIN games ON games.id = game_id AND games.deleted_at IS NULL
           ORDER BY shelf, position, game_id`,
        );
        return rows.map(({ apart, ...row }) => ({
          ...row,
          pose: toPose(row.pose),
          ...(apart ? { apart: true } : {}),
        }));
      }),

    /** Turns one game, or a whole shelf in one go. */
    turn: (shelf: LibraryFilter, gameIds: readonly string[], pose: Pose): Promise<void> =>
      db.transaction(async (sql) => {
        const at = now().toISOString();
        for (const id of gameIds) {
          if (pose === 'cover') {
            await sql.run(
              'DELETE FROM placements WHERE shelf = ? AND game_id = ? AND position IS NULL',
              shelf,
              id,
            );
            await sql.run(
              'UPDATE placements SET pose = NULL, apart = NULL, updated_at = ? WHERE shelf = ? AND game_id = ?',
              at,
              shelf,
              id,
            );
          } else {
            await sql.run(
              `INSERT INTO placements (shelf, game_id, pose, updated_at) VALUES (?, ?, ?, ?)
               ON CONFLICT (shelf, game_id) DO UPDATE SET pose = excluded.pose, updated_at = excluded.updated_at`,
              shelf,
              id,
              pose,
              at,
            );
          }
        }
      }),

    /** Lays a game beside the stack before it, or on it again. */
    setApart: (shelf: LibraryFilter, gameId: string, isApart: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          'UPDATE placements SET apart = ?, updated_at = ? WHERE shelf = ? AND game_id = ? AND pose IS NOT NULL',
          isApart ? 1 : null,
          now().toISOString(),
          shelf,
          gameId,
        );
      }),

    /**
     * Puts a collection in this order. Play states keep theirs in the setting `libraryOrder`, which also
     * sorts the list, and Up next has its own, so that each order is kept in one place.
     */
    arrange: (collectionId: string, gameIds: readonly string[]): Promise<void> =>
      db.transaction(async (sql) => {
        const shelf = `in:${collectionId}`;
        const at = now().toISOString();
        await sql.run('DELETE FROM placements WHERE shelf = ? AND pose IS NULL', shelf);
        await sql.run('UPDATE placements SET position = NULL WHERE shelf = ?', shelf);
        for (const [index, id] of gameIds.entries()) {
          await sql.run(
            `INSERT INTO placements (shelf, game_id, position, updated_at) VALUES (?, ?, ?, ?)
             ON CONFLICT (shelf, game_id) DO UPDATE SET position = excluded.position, updated_at = excluded.updated_at`,
            shelf,
            id,
            index + 1,
            at,
          );
        }
      }),
  };
}

export type ShelfRepository = ReturnType<typeof createShelfRepository>;
