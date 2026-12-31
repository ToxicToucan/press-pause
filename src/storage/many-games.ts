/** Changes many games at once, in one save with one Undo. */

import type { Game, PlayState } from '@/domain/games/game';

import type { Database, Sql } from './database';
import { gameWriter, readGames } from './games';
import type { RecordTools } from './record-tools';
import { dropChange, noteChange, putBackStateTime } from './state-changes';

/** One change for every game that was picked. */
export type ManyChange =
  | { playState: PlayState }
  | { favorite: boolean }
  /** On puts them at the end of Up next, in the order they are given. */
  | { queued: boolean }
  | { archived: boolean }
  | { deleted: true };

/** Takes a change back in one step, and leaves alone what it didn't change. */
export type TakeBack = () => Promise<void>;

const listed = 'IN (SELECT value FROM json_each(?))';
const idsOf = (games: Game[]) => JSON.stringify(games.map(({ id }) => id));

/** Changes many games at once. All of it is saved, or none of it. */
export function createManyRepository(db: Database, tools: RecordTools) {
  const { now } = tools;
  const writer = gameWriter(tools);

  /** Sets one column of the library for some games, with a value of its own for each. */
  async function setColumn(
    sql: Sql,
    column: 'favorite' | 'queue_position' | 'archived_at',
    games: Game[],
    valueOf: (game: Game, index: number) => string | number | null,
  ) {
    const at = now().toISOString();
    for (const [index, game] of games.entries()) {
      await sql.run(
        `UPDATE library_entries SET ${column} = ?, updated_at = ?, version = version + 1 WHERE game_id = ?`,
        valueOf(game, index),
        at,
        game.id,
      );
    }
  }

  const takeBack =
    (work: (sql: Sql) => Promise<void>): TakeBack =>
    () =>
      db.transaction(work);

  /**
   * Many games are changed to tidy up, not because they were all played today. So it doesn't count as
   * playing them in Your year, and Beaten leaves Finished on alone.
   */
  async function setState(sql: Sql, games: Game[], playState: PlayState): Promise<void> {
    for (const game of games) {
      const { id, playState: was, finishedOn } = game;
      const after = playState === 'beaten' ? finishedOn : await writer.finishedAfter(sql, game, playState);
      await noteChange(sql, tools, { gameId: id, was, state: playState, source: 'file' });
      await writeState(sql, id, playState, after);
    }
  }

  const writeState = (sql: Sql, id: string, playState: PlayState, finishedOn: string | null) =>
    sql.run(
      `UPDATE library_entries SET play_state = ?, finished_on = ?, updated_at = ?, version = version + 1
       WHERE game_id = ?`,
      playState,
      finishedOn,
      now().toISOString(),
      id,
    );

  return {
    /** Games that are that way already stay out of it, and out of Undo. */
    change: (ids: readonly string[], change: ManyChange): Promise<TakeBack> =>
      db.transaction(async (sql) => {
        const all = new Map((await readGames(sql)).map((game) => [game.id, game]));
        const games = ids.flatMap((id) => all.get(id) ?? []);

        if ('playState' in change) {
          const { playState } = change;
          const changed = games.filter((game) => game.playState !== playState);
          // One game is the same change as from its own menu.
          if (games.length === 1)
            for (const { id } of changed) await writer.setStatus(sql, id, { playState });
          else await setState(sql, changed, playState);
          return takeBack(async (undo) => {
            for (const { id, playState: before, finishedOn } of changed) {
              const isNewest = await dropChange(undo, id, before, playState);
              if (isNewest) {
                await writeState(undo, id, before, finishedOn);
                await putBackStateTime(undo, id, before);
                // It was changed again since. Then going back is one more change.
              } else if (await writer.read(undo, id)) await writer.setStatus(undo, id, { playState: before });
            }
          });
        }
        if ('favorite' in change) {
          const changed = games.filter(({ favorite }) => favorite !== change.favorite);
          await setColumn(sql, 'favorite', changed, () => Number(change.favorite));
          return takeBack((undo) => setColumn(undo, 'favorite', changed, () => Number(!change.favorite)));
        }
        if ('queued' in change) {
          const changed = games.filter(({ queuePosition }) => (queuePosition !== null) !== change.queued);
          const last = Math.max(0, ...[...all.values()].map(({ queuePosition }) => queuePosition ?? 0));
          await setColumn(sql, 'queue_position', changed, (_, index) =>
            change.queued ? last + index + 1 : null,
          );
          return takeBack((undo) =>
            setColumn(undo, 'queue_position', changed, ({ queuePosition }) => queuePosition),
          );
        }
        if ('archived' in change) {
          const changed = games.filter(({ archivedAt }) => (archivedAt !== null) !== change.archived);
          const at = now().toISOString();
          await setColumn(sql, 'archived_at', changed, () => (change.archived ? at : null));
          return takeBack((undo) => setColumn(undo, 'archived_at', changed, ({ archivedAt }) => archivedAt));
        }
        const at = now().toISOString();
        await sql.run(
          `UPDATE games SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id ${listed}`,
          at,
          at,
          idsOf(games),
        );
        await sql.run(
          `UPDATE plays SET ended_at = ?, updated_at = ?, version = version + 1
           WHERE ended_at IS NULL AND game_id ${listed}`,
          at,
          at,
          idsOf(games),
        );
        return takeBack((undo) =>
          undo.run(
            `UPDATE games SET deleted_at = NULL, updated_at = ?, version = version + 1 WHERE id ${listed}`,
            now().toISOString(),
            idsOf(games),
          ),
        );
      }),

    /** Puts the games in each collection that says true, and takes them out of each that says false. */
    collect: (ids: readonly string[], changes: ReadonlyMap<string, boolean>): Promise<TakeBack> =>
      db.transaction(async (sql) => {
        const undo: { collectionId: string; isIn: boolean; gameIds: string }[] = [];
        const put = (to: Sql, collectionId: string, isIn: boolean, gameIds: string) =>
          to.run(
            isIn
              ? `INSERT OR IGNORE INTO collection_games (collection_id, game_id)
                 SELECT collections.id, games.id FROM collections, games
                 WHERE collections.id = ? AND games.id ${listed}`
              : `DELETE FROM collection_games WHERE collection_id = ? AND game_id ${listed}`,
            collectionId,
            gameIds,
          );
        for (const [collectionId, isIn] of changes) {
          const inside = await sql.all<{ id: string }>(
            'SELECT game_id AS id FROM collection_games WHERE collection_id = ?',
            collectionId,
          );
          const there = new Set(inside.map(({ id }) => id));
          const gameIds = JSON.stringify(ids.filter((id) => there.has(id) !== isIn));
          await put(sql, collectionId, isIn, gameIds);
          undo.push({ collectionId, isIn: !isIn, gameIds });
        }
        return takeBack(async (back) => {
          for (const { collectionId, isIn, gameIds } of undo) await put(back, collectionId, isIn, gameIds);
        });
      }),
  };
}

export type ManyRepository = ReturnType<typeof createManyRepository>;
