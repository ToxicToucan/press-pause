/** Gathers what Your year needs to know in which months a game was played. */

import type { Game } from '@/domain/games/game';
import type { HandMonth, PlayedData, PlayedMark } from '@/domain/games/year';

import type { Database, Sql } from './database';
import { gameWriter, readStateChanges } from './games';
import type { RecordTools } from './record-tools';
import { notInDeletedRun } from './run-sql';
import { readFinishes } from './play-time';

/** `at` is only there to put one back as it was. */
type MonthRow = Pick<HandMonth, 'month' | 'isIn'> & { at?: string };
type YearChange = {
  gameId: string;
  year: number;
  months: MonthRow[];
  /** Left out to keep what the game says. */
  finishedOn?: string | null;
};

/** Every table with a day on which a game was played or written about, once for each hour. */
const sources: [table: string, column: string, kind: PlayedMark['kind']][] = [
  ['sessions', 'played_at', 'played'],
  ['plays', 'started_at', 'played'],
  ['sittings', 'started_at', 'played'],
  ['entries', 'created_at', 'written'],
  ['entries', 'done_at', 'written'],
];

/**
 * Signs that a game was played, at most one for an hour. The first 13 letters of a moment are its day and
 * hour. It reads what the journal knows anyway, so the player never has to fill in months.
 */
const readMarks = (sql: Sql): Promise<PlayedMark[]> =>
  sql.all<PlayedMark>(
    sources
      .map(
        ([table, column, kind]) => `
        SELECT ${table}.game_id AS gameId, max(${table}.${column}) AS at, '${kind}' AS kind FROM ${table}
        JOIN games ON games.id = ${table}.game_id AND games.deleted_at IS NULL
        WHERE ${table}.${column} IS NOT NULL AND ${notInDeletedRun(table)}
          ${table === 'sittings' ? '' : `AND ${table}.deleted_at IS NULL`}
        GROUP BY ${table}.game_id, substr(${table}.${column}, 1, 13)`,
      )
      .join(' UNION ALL '),
  );

/** The months the player put in or took out by hand. These win over what the app works out. */
const readByHand = async (sql: Sql): Promise<HandMonth[]> =>
  (
    await sql.all<Omit<HandMonth, 'isIn'> & { isIn: number }>(
      `SELECT game_id AS gameId, month, is_in AS isIn, played_months.updated_at AS at FROM played_months
       JOIN games ON games.id = game_id AND games.deleted_at IS NULL`,
    )
  ).map((row) => ({ ...row, isIn: row.isIn === 1 }));

/** The months each game was played in: what tells them, and what the player corrected. */
export function createYearRepository(db: Database, tools: RecordTools) {
  const writer = gameWriter(tools);

  const readYear = async (sql: Sql, gameId: string, year: number): Promise<MonthRow[]> =>
    (
      await sql.all<{ month: string; isIn: number; at: string }>(
        'SELECT month, is_in AS isIn, updated_at AS at FROM played_months WHERE game_id = ? AND substr(month, 1, 4) = ?',
        gameId,
        String(year),
      )
    ).map((row) => ({ ...row, isIn: row.isIn === 1 }));

  /** Saves what the player corrected in one year of a game. */
  const writeYear = async (sql: Sql, gameId: string, year: number, months: MonthRow[]) => {
    await sql.run(
      'DELETE FROM played_months WHERE game_id = ? AND substr(month, 1, 4) = ?',
      gameId,
      String(year),
    );
    for (const { month, isIn, at } of months) {
      await sql.run(
        'INSERT INTO played_months (game_id, month, is_in, updated_at) VALUES (?, ?, ?, ?)',
        gameId,
        month,
        Number(isIn),
        at ?? tools.now().toISOString(),
      );
    }
  };

  return {
    read: (): Promise<PlayedData> =>
      db.read(async (sql) => ({
        marks: await readMarks(sql),
        changes: await readStateChanges(sql),
        finishes: await readFinishes(sql),
        byHand: await readByHand(sql),
      })),

    /**
     * Replaces what the player said about one game in one year. A game that hasn't been started and gets
     * a day it was beaten is beaten. Gives back what it was, for Undo.
     */
    save: ({ gameId, year, months, finishedOn }: YearChange): Promise<YearChange & Pick<Game, 'playState'>> =>
      db.transaction(async (sql) => {
        const game = await writer.mustRead(sql, gameId);
        const before = {
          gameId,
          year,
          months: await readYear(sql, gameId, year),
          finishedOn: game.finishedOn,
          playState: game.playState,
        };
        await writeYear(sql, gameId, year, months);
        if (finishedOn !== undefined && finishedOn !== game.finishedOn) {
          const isNew = finishedOn !== null && game.playState === 'notStarted';
          await writer.setStatus(sql, gameId, { finishedOn, ...(isNew && { playState: 'beaten' as const }) });
        }
        return before;
      }),

    /** Puts back what `save` gave. */
    undo: ({ playState, ...before }: YearChange & Pick<Game, 'playState'>): Promise<void> =>
      db.transaction(async (sql) => {
        const game = await writer.mustRead(sql, before.gameId);
        if (game.playState !== playState) await writer.undoState(sql, before.gameId, playState);
        await writer.setStatus(sql, before.gameId, { finishedOn: before.finishedOn });
        await writeYear(sql, before.gameId, before.year, before.months);
      }),
  };
}

export type YearRepository = ReturnType<typeof createYearRepository>;
