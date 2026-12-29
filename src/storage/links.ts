/** Web links the player keeps with a game, a person or a place. */

import type { Link, LinkDetails, LinkKind, LinkOwner } from '@/domain/journal/link';

import type { Database, Sql } from './database';
import { currentRunOf, inCurrentRun, type RecordTools } from './games';
import { readHider } from './hidden';

type LinkRow = {
  id: string;
  game_id: string;
  person_id: string | null;
  place_id: string | null;
  entry_id: string | null;
  kind: string;
  url: string;
  label: string | null;
  language: string | null;
  start: number | null;
  is_main: number;
};

const toLink = (row: LinkRow): Link => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  personId: row.person_id,
  placeId: row.place_id,
  entryId: row.entry_id,
  kind: row.kind as LinkKind,
  url: row.url,
  label: row.label,
  language: row.language,
  start: row.start,
  isMain: row.is_main === 1,
});

/** Everything the app can do with links. */
export function createLinkRepository(db: Database, { now, newId }: RecordTools) {
  /** One main wiki per playthrough, so the one before steps down. */
  async function setMain(sql: Sql, gameId: string, id: string, isMain: boolean) {
    const at = now().toISOString();
    await sql.run(
      `UPDATE links SET is_main = 0, updated_at = ?, version = version + 1
       WHERE game_id = ? AND is_main = 1 AND (? = 1 OR id = ?) AND ${inCurrentRun('links')}`,
      at,
      gameId,
      Number(isMain),
      id,
    );
    if (isMain) await sql.run('UPDATE links SET is_main = 1, updated_at = ? WHERE id = ?', at, id);
  }

  return {
    /** The main wiki first, then in the order they were added. */
    list: (gameId: string): Promise<Link[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<LinkRow>(
          `SELECT * FROM links WHERE game_id = ? AND deleted_at IS NULL AND ${inCurrentRun('links')}
           ORDER BY is_main DESC, created_at, id`,
          gameId,
        );
        const hider = await readHider(sql, gameId);
        return rows.map((row) => hider('link', toLink(row)));
      }),

    /** With its address, once the player asks to see it. */
    reveal: (id: string): Promise<Link | null> =>
      db.read(async (sql) => {
        const row = await sql.first<LinkRow>(
          `SELECT * FROM links WHERE id = ? AND deleted_at IS NULL AND ${inCurrentRun('links')}`,
          id,
        );
        return row && toLink(row);
      }),

    add: (gameId: string, details: LinkDetails, owner: LinkOwner, isMain: boolean): Promise<string> =>
      db.transaction(async (sql) => {
        const id = newId();
        const at = now().toISOString();
        await sql.run(
          `INSERT INTO links (id, game_id, person_id, place_id, entry_id, kind, url, label, language, start,
             created_at, updated_at, playthrough_id)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, ${currentRunOf('?2')})`,
          id,
          gameId,
          owner.personId,
          owner.placeId,
          owner.entryId,
          details.kind,
          details.url,
          details.label,
          details.language,
          details.start,
          at,
        );
        if (isMain) await setMain(sql, gameId, id, true);
        return id;
      }),

    edit: (gameId: string, id: string, details: LinkDetails, isMain: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          `UPDATE links SET kind = ?, url = ?, label = ?, language = ?, start = ?, updated_at = ?,
             version = version + 1 WHERE id = ?`,
          details.kind,
          details.url,
          details.label,
          details.language,
          details.start,
          now().toISOString(),
          id,
        );
        await setMain(sql, gameId, id, isMain);
      }),

    remove: (id: string): Promise<void> =>
      db.transaction((sql) => {
        const at = now().toISOString();
        return sql.run(
          'UPDATE links SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          at,
          at,
          id,
        );
      }),

    /** Undoes `remove`. It is only the main wiki again if no other took its place. */
    restore: (id: string): Promise<void> =>
      db.transaction((sql) =>
        sql.run(
          `UPDATE links SET deleted_at = NULL, updated_at = ?1, version = version + 1,
             is_main = is_main AND NOT EXISTS (
               SELECT 1 FROM links AS other WHERE other.game_id = links.game_id AND other.is_main = 1
                 AND other.playthrough_id IS links.playthrough_id
                 AND other.deleted_at IS NULL AND other.id <> links.id
             )
           WHERE id = ?2`,
          now().toISOString(),
          id,
        ),
      ),
  };
}

export type LinkRepository = ReturnType<typeof createLinkRepository>;
