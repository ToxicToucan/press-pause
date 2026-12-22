import { parseGameTitle, type Game, type Playthrough } from '@/domain/game';

import type { Database, Sql } from './database';

export type RecordTools = {
  now: () => Date;
  newId: () => string;
};

type GameRow = { id: string; title: string; created_at: string; updated_at: string };

const toGame = (row: GameRow): Game => ({
  id: row.id,
  title: row.title,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

async function currentPlaythrough(sql: Sql, gameId: string): Promise<Playthrough | null> {
  const row = await sql.first<{ id: string; game_id: string; edition_id: string; started_at: string }>(
    `SELECT id, game_id, edition_id, started_at FROM playthroughs
     WHERE game_id = ? AND is_current = 1 AND deleted_at IS NULL`,
    gameId,
  );
  return (
    row && { id: row.id, gameId: row.game_id, editionId: row.edition_id, startedAt: row.started_at }
  );
}

export function createGameRepository(db: Database, { now, newId }: RecordTools) {
  return {
    /** Newest first. The id breaks ties so the order never shuffles. */
    list: (): Promise<Game[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<GameRow>(
          `SELECT id, title, created_at, updated_at FROM games
           WHERE deleted_at IS NULL ORDER BY created_at DESC, id`,
        );
        return rows.map(toGame);
      }),

    find: (id: string): Promise<Game | null> =>
      db.read(async (sql) => {
        const row = await sql.first<GameRow>(
          `SELECT id, title, created_at, updated_at FROM games
           WHERE id = ? AND deleted_at IS NULL`,
          id,
        );
        return row && toGame(row);
      }),

    /** Adds the game with one edition. A playthrough waits for the first journal entry. */
    async add(input: { title: string }): Promise<Game> {
      const title = parseGameTitle(input.title);
      const at = now().toISOString();
      const game: Game = { id: newId(), title, createdAt: at, updatedAt: at };
      await db.transaction(async (sql) => {
        await sql.run(
          'INSERT INTO games (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
          game.id,
          title,
          at,
          at,
        );
        await sql.run(
          'INSERT INTO editions (id, game_id, created_at, updated_at) VALUES (?, ?, ?, ?)',
          newId(),
          game.id,
          at,
          at,
        );
      });
      return game;
    },

    /** Call this from the first journal action. Later calls return the same playthrough. */
    ensurePlaythrough: (gameId: string): Promise<Playthrough> =>
      db.transaction(async (sql) => {
        const existing = await currentPlaythrough(sql, gameId);
        if (existing) return existing;

        const edition = await sql.first<{ id: string }>(
          `SELECT editions.id FROM editions JOIN games ON games.id = editions.game_id
           WHERE games.id = ? AND games.deleted_at IS NULL AND editions.deleted_at IS NULL
           ORDER BY editions.created_at, editions.id LIMIT 1`,
          gameId,
        );
        if (!edition) throw new Error('This game is no longer in the library.');

        const at = now().toISOString();
        const playthrough = { id: newId(), gameId, editionId: edition.id, startedAt: at };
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
        return playthrough;
      }),
  };
}

export type GameRepository = ReturnType<typeof createGameRepository>;
