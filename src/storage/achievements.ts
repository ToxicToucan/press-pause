/** Achievements the player makes up: listing, saving, earning and deleting them. */

import { parseAchievement, type Achievement, type AchievementDetails } from '@/domain/journal/achievement';
import { ValidationError } from '@/domain/basics/errors';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';

type AchievementRow = {
  id: string;
  game_id: string;
  playthrough_id: string;
  title: string;
  icon: string;
  notes: string | null;
  earned_on: string | null;
  entry_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Only the current playthrough's. Another run has a list of its own. */
const selectAchievements = `
  SELECT achievements.* FROM achievements
  JOIN games ON games.id = achievements.game_id AND games.deleted_at IS NULL
  JOIN playthroughs ON playthroughs.id = achievements.playthrough_id AND playthroughs.is_current = 1
  WHERE achievements.deleted_at IS NULL`;

/**
 * From a row of the database to what the app works with. What is hidden is filled in later by `readHider`.
 */
const toAchievement = (row: AchievementRow): Achievement => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  title: row.title,
  icon: row.icon,
  notes: row.notes,
  earnedOn: row.earned_on,
  // Kept while the to-do is deleted, so the link is there again when it comes back.
  entryId: row.entry_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Everything the app can do with achievements. */
export function createAchievementRepository(db: Database, tools: RecordTools) {
  const { now, newId } = tools;

  const mustRead = async (sql: Sql, id: string): Promise<AchievementRow> => {
    const row = await sql.first<AchievementRow>(`${selectAchievements} AND achievements.id = ?`, id);
    if (!row) throw new ValidationError('This achievement is no longer here.');
    return row;
  };

  /** Refuses a to-do that is gone, or belongs to another game or playthrough. */
  const checkEntry = async (sql: Sql, entryId: string | null, playthroughId: string) => {
    if (!entryId) return;
    const found = await sql.first(
      `SELECT 1 FROM entries WHERE id = ? AND playthrough_id = ? AND kind = 'todo' AND deleted_at IS NULL`,
      entryId,
      playthroughId,
    );
    if (!found) throw new ValidationError('The linked to-do is no longer here. Pick another one.');
  };

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE achievements SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Every one of this playthrough, oldest first. */
    list: (gameId: string): Promise<Achievement[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const rows = await sql.all<AchievementRow>(
          `${selectAchievements} AND achievements.game_id = ? ORDER BY achievements.created_at, achievements.id`,
          gameId,
        );
        return rows.map((row) => hider('achievement', toAchievement(row)));
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (id: string): Promise<Achievement | null> =>
      db.read(async (sql) => {
        const row = await sql.first<AchievementRow>(`${selectAchievements} AND achievements.id = ?`, id);
        return row && toAchievement(row);
      }),

    add: (gameId: string, input: AchievementDetails): Promise<string> =>
      db.transaction(async (sql) => {
        const { title, icon, notes, earnedOn, entryId } = parseAchievement(input);
        const playthrough = await ensurePlaythrough(sql, gameId, tools);
        await checkEntry(sql, entryId, playthrough.id);
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO achievements
             (id, game_id, playthrough_id, title, icon, notes, earned_on, entry_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          playthrough.id,
          title,
          icon,
          notes,
          earnedOn,
          entryId,
          at,
          at,
        );
        return id;
      }),

    edit: (id: string, input: AchievementDetails): Promise<void> =>
      db.transaction(async (sql) => {
        const { title, icon, notes, earnedOn, entryId } = parseAchievement(input);
        const before = await mustRead(sql, id);
        if (entryId !== before.entry_id) await checkEntry(sql, entryId, before.playthrough_id);
        await sql.run(
          `UPDATE achievements SET title = ?, icon = ?, notes = ?, earned_on = ?, entry_id = ?,
             updated_at = ?, version = version + 1 WHERE id = ?`,
          title,
          icon,
          notes,
          earnedOn,
          entryId,
          now().toISOString(),
          id,
        );
      }),

    /** The day it was earned, or null to take that back. Nothing else about it changes. */
    setEarned: (id: string, day: string | null): Promise<void> =>
      db.transaction(async (sql) => {
        await mustRead(sql, id);
        await sql.run(
          'UPDATE achievements SET earned_on = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          day,
          now().toISOString(),
          id,
        );
      }),

    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type AchievementRepository = ReturnType<typeof createAchievementRepository>;
