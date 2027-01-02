/** Web links the player keeps with a game, a person or a place. */

import type { Link, LinkDetails, LinkKind, LinkOwner } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { parsePlace, writePlace, type ReadingPlace } from '@/domain/journal/reading-place';

import type { Database, Sql } from './database';
import type { RecordTools } from './record-tools';
import { currentRunOf, inCurrentRun } from './run-sql';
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
  is_manual: number;
  place: string | null;
};

/** From a row of the database to a link, with the place where the player stopped reading. */
const toLink = (row: LinkRow): Link => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  personId: row.person_id,
  placeId: row.place_id,
  entryId: row.entry_id,
  kind: row.is_manual === 1 ? 'manual' : (row.kind as LinkKind),
  url: row.url,
  label: row.label,
  language: row.language,
  start: row.start,
  isMain: row.is_main === 1,
  place: parsePlace(row.place)?.place ?? null,
  readAt: parsePlace(row.place)?.at ?? 0,
});

/** The table came before manuals and only takes the kinds of that time, so a manual is a guide with a mark. */
const toColumns = (kind: LinkKind) => ({
  kind: kind === 'manual' ? 'guide' : kind,
  isManual: Number(kind === 'manual'),
});

/** Saves a new link. `place` is the exact spot on the page of a PDF that it leads to. */
export async function insertLink(
  sql: Sql,
  { now, newId }: Pick<RecordTools, 'now' | 'newId'>,
  gameId: string,
  details: LinkDetails,
  owner: LinkOwner,
  place: ReadingPlace | null = null,
): Promise<string> {
  const id = newId();
  await sql.run(
    `INSERT INTO links (id, game_id, person_id, place_id, entry_id, kind, url, label, language, start,
       created_at, updated_at, is_manual, place, playthrough_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, ?12, ?13, ${currentRunOf('?2')})`,
    id,
    gameId,
    owner.personId,
    owner.placeId,
    owner.entryId,
    toColumns(details.kind).kind,
    details.url,
    details.label,
    details.language,
    details.start,
    now().toISOString(),
    toColumns(details.kind).isManual,
    // Nobody read there yet, so the moment is left at the start of time.
    place && writePlace({ place, at: 0 }),
  );
  return id;
}

/** Everything the app can do with links. */
export function createLinkRepository(db: Database, { now, newId }: RecordTools) {
  /**
   * One main wiki per playthrough. A new one takes the mark off whichever had it. Taking the mark off this
   * link leaves the others alone.
   */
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

    add: (
      gameId: string,
      details: LinkDetails,
      owner: LinkOwner,
      isMain: boolean,
      place: ReadingPlace | null = null,
    ): Promise<string> =>
      db.transaction(async (sql) => {
        const id = await insertLink(sql, { now, newId }, gameId, details, owner, place);
        if (isMain) await setMain(sql, gameId, id, true);
        return id;
      }),

    edit: (gameId: string, id: string, details: LinkDetails, isMain: boolean): Promise<void> =>
      db.transaction(async (sql) => {
        await sql.run(
          // Another address is another page, so the place in the old one means nothing there. Neither does it
          // when a link to one page of a PDF gets another page.
          `UPDATE links SET kind = ?, is_manual = ?,
             place = CASE WHEN url = ? AND (start IS ? OR url NOT LIKE 'pdf:%') THEN place END, url = ?,
             label = ?, language = ?, start = ?, updated_at = ?, version = version + 1 WHERE id = ?`,
          toColumns(details.kind).kind,
          toColumns(details.kind).isManual,
          details.url,
          details.start,
          details.url,
          details.label,
          details.language,
          details.start,
          now().toISOString(),
          id,
        );
        await setMain(sql, gameId, id, isMain);
      }),

    /**
     * Where the player stopped. Quietly while a page is open, because it comes again and again, and out loud
     * when the page closes. `url` is what the page was opened for. When the link has another address by now,
     * the place says nothing about it.
     */
    keepPlace: (
      id: string,
      place: ReadingPlace,
      isQuiet = false,
      url: string | null = null,
    ): Promise<void> => {
      const work = (sql: Sql) =>
        sql.run(
          'UPDATE links SET place = ?1 WHERE id = ?2 AND (?3 IS NULL OR url = ?3)',
          writePlace({ place, at: Date.now() }),
          id,
          url,
        );
      return isQuiet ? db.quietTransaction(work) : db.transaction(work);
    },

    /** Every PDF that something points at, also from Deleted or a half-written form, by its SHA-256. */
    pdfs: (): Promise<string[]> =>
      db.read(async (sql) => {
        const rows = await sql.all<{ words: string }>(
          `SELECT url AS words FROM links WHERE url LIKE 'pdf:%'
           UNION ALL SELECT body FROM drafts WHERE body LIKE '%pdf:%'`,
        );
        const found = rows.flatMap(({ words }) => words.match(/pdf:[0-9a-f]{64}/g) ?? []);
        return [...new Set(found.flatMap((url) => pdfIn(url) ?? []))];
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
