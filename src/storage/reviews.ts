/** What the player thought of a game at different times. */

import { ValidationError } from '@/domain/basics/errors';
import { parseThought, thoughtKinds, type GameThought, type ThoughtDetails } from '@/domain/games/review';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';

type ReviewRow = {
  id: string;
  game_id: string;
  kind: string;
  text: string;
  day: string;
};

/** Only the current playthrough's. Another run has thoughts of its own. */
const selectReviews = `
  SELECT reviews.id, reviews.game_id, reviews.kind, reviews.text, reviews.day FROM reviews
  JOIN games ON games.id = reviews.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = reviews.playthrough_id AND playthroughs.is_current = 1
  WHERE reviews.deleted_at IS NULL`;

/** From a row of the database to a review or thought. */
const toThought = (row: ReviewRow): GameThought => ({
  id: row.id,
  gameId: row.game_id,
  kind: Object.hasOwn(thoughtKinds, row.kind) ? (row.kind as GameThought['kind']) : 'midway',
  text: row.text,
  day: row.day,
});

/** What the player thought of a game at different times. The review on the game stays apart from these. */
export function createReviewRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  // Says so instead of saving into nothing, for a form that was open while the review was deleted
  // elsewhere.
  const mustExist = async (sql: Sql, id: string): Promise<void> => {
    if (!(await sql.first(`${selectReviews} AND reviews.id = ?`, id))) {
      throw new ValidationError('This is no longer here.');
    }
  };

  // Deleting only marks the row, so undo is the same step the other way round.
  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE reviews SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Every one of this playthrough, in the order of their days. */
    list: (gameId: string): Promise<GameThought[]> =>
      db.read(async (sql) =>
        (
          await sql.all<ReviewRow>(
            `${selectReviews} AND reviews.game_id = ? ORDER BY reviews.day, reviews.created_at, reviews.id`,
            gameId,
          )
        ).map(toThought),
      ),

    add: (gameId: string, input: ThoughtDetails): Promise<string> =>
      db.transaction(async (sql) => {
        const { kind, text, day } = parseThought(input);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO reviews (id, game_id, playthrough_id, kind, text, day, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          kind,
          text,
          day,
          at,
          at,
        );
        return id;
      }),

    edit: (id: string, input: ThoughtDetails): Promise<void> =>
      db.transaction(async (sql) => {
        const { kind, text, day } = parseThought(input);
        await mustExist(sql, id);
        await sql.run(
          'UPDATE reviews SET kind = ?, text = ?, day = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          kind,
          text,
          day,
          now().toISOString(),
          id,
        );
      }),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type ReviewRepository = ReturnType<typeof createReviewRepository>;
