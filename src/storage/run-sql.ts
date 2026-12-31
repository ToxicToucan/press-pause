/**
 * Pieces of SQL about playthroughs, which the code calls runs. Most records of a game belong to one, and a
 * page only shows those of the one that is open. These say that the same way in every query.
 *
 * Each gives back text to put in a query. What goes in is the name of a table or a parameter such as `?1`,
 * never something the player typed.
 */

/** Leaves out what belongs to a playthrough that was deleted. */
export const notInDeletedRun = (table: string) =>
  `${table}.playthrough_id NOT IN (SELECT id FROM playthroughs WHERE deleted_at IS NOT NULL)`;

/** Only what a page may show of a photo or a link: nothing from another playthrough. */
export const inCurrentRun = (table: string) => `(${table}.playthrough_id IS NULL OR EXISTS (
  SELECT 1 FROM playthroughs WHERE id = ${table}.playthrough_id AND is_current = 1
))`;

/** The playthrough a new photo or link goes to. Null while the game has none. */
export const currentRunOf = (gameId: string) =>
  `(SELECT id FROM playthroughs WHERE game_id = ${gameId} AND is_current = 1 AND deleted_at IS NULL)`;

/** Minutes the player added by hand in every playthrough but the current one. */
export const otherExtraMinutes = (gameId: string) => `coalesce((
  SELECT sum(extra_minutes) FROM playthroughs
  WHERE game_id = ${gameId} AND is_current = 0 AND deleted_at IS NULL
), 0)`;
