/** Places, which lie inside each other like folders. "Castle > East Hall" finds or makes both. */

import { ValidationError } from '@/domain/basics/errors';
import {
  findPlaces,
  isInside,
  parsePlaceName,
  parsePlacePath,
  placeChain,
  placePath,
  sameName,
  type Place,
  type PlaceDetails,
} from '@/domain/world/place';

import { parseAliases, readList } from '@/domain/world/person';

import type { Database, Sql } from './database';
import { ensurePlaythrough } from './games';
import type { RecordTools } from './record-tools';
import { readHider } from './hidden';
import { followRename } from './text-links';

type PlaceRow = {
  id: string;
  game_id: string;
  name: string;
  aliases: string;
  parent_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

/** From a row of the database to a place. */
const toPlace = (row: PlaceRow): Place => ({
  id: row.id,
  gameId: row.game_id,
  hidden: [],
  name: row.name,
  aliases: readList(row.aliases),
  parentId: row.parent_id,
  notes: row.notes,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** The places of the current playthrough, hidden names included. Those never go to a screen. */
export const readPlaces = (sql: Sql, gameId: string) => readPlacesOf(sql, [gameId]);

/** Of several games in one go. */
export async function readPlacesOf(sql: Sql, gameIds: string[]): Promise<Place[]> {
  const rows = await sql.all<PlaceRow>(
    `SELECT places.* FROM places
     JOIN games ON games.id = places.game_id AND games.deleted_at IS NULL
     JOIN playthroughs ON playthroughs.id = places.playthrough_id AND playthroughs.is_current = 1
     WHERE places.deleted_at IS NULL AND places.game_id IN (SELECT value FROM json_each(?))
     ORDER BY places.created_at, places.id`,
    JSON.stringify(gameIds),
  );
  return rows.map(toPlace);
}

/** Adds a place. */
async function insertPlace(
  sql: Sql,
  { now, newId }: RecordTools,
  owner: { gameId: string; playthroughId: string },
  { name, aliases = [], parentId, notes }: PlaceDetails,
): Promise<string> {
  const id = newId();
  const at = now().toISOString();
  await sql.run(
    `INSERT INTO places (id, game_id, playthrough_id, name, aliases, parent_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    owner.gameId,
    owner.playthroughId,
    name,
    JSON.stringify(aliases),
    parentId,
    notes,
    at,
    at,
  );
  return id;
}

/**
 * The place a form means: the one picked from the list, or the one typed, which
 * is made if it is new.
 */
export async function resolvePlace(
  sql: Sql,
  tools: RecordTools,
  owner: { gameId: string; playthroughId: string },
  picked: { placeId: string | null; place: string | null },
  /** Where the record points now. */
  current: string | null = null,
): Promise<string | null> {
  const places = await readPlaces(sql, owner.gameId);
  // A deleted place doesn't show in a form, so leaving it as it is isn't a choice. Restoring it brings the link back.
  const gone = await sql.first<{ id: string }>(
    'SELECT id FROM places WHERE id = ? AND deleted_at IS NOT NULL',
    current,
  );
  if (gone && picked.placeId === gone.id) return gone.id;
  if (picked.placeId) {
    if (!places.some(({ id }) => id === picked.placeId)) {
      throw new ValidationError('That place is no longer here. Pick another one.');
    }
    return picked.placeId;
  }
  const names = parsePlacePath(picked.place ?? '');
  if (names.length === 0) return gone?.id ?? null;

  // Start from the most of the path that already exists.
  for (let known = names.length; known >= 0; known--) {
    let parentId: string | null = null;
    if (known > 0) {
      const found = findPlaces(names.slice(0, known), places);
      const exact = found.filter(({ id }) => placeChain(id, places).length === known);
      const [match] = exact.length === 1 ? exact : found;
      if (!match) continue;
      if (found.length > 1 && exact.length !== 1) {
        const hider = await readHider(sql, owner.gameId);
        const shown = places.map((place) => hider('place', place));
        throw new ValidationError(
          `There's more than one ${match.name}: ${found.map(({ id }) => placePath(id, shown)).join(', ')}. Pick one from the list.`,
        );
      }
      parentId = match.id;
    }
    for (const name of names.slice(known)) {
      parentId = await insertPlace(sql, tools, owner, { name, parentId, notes: null });
    }
    return parentId;
  }
  return null;
}

/** Everything the app can do with places. */
export function createPlaceRepository(db: Database, tools: RecordTools) {
  const { now } = tools;

  /** Refuses a place inside itself, or inside one that is gone. */
  async function check(
    sql: Sql,
    gameId: string,
    input: PlaceDetails,
    self: string | null,
  ): Promise<PlaceDetails> {
    const details = {
      ...input,
      name: parsePlaceName(input.name),
      ...(input.aliases && { aliases: parseAliases(input.aliases) }),
      notes: input.notes?.trim() || null,
    };
    const places = await readPlaces(sql, gameId);
    const { parentId } = details;
    // Something inside a deleted place still points at it, so that restoring that place brings all of it back.
    const isGone =
      self !== null &&
      parentId !== null &&
      (await sql.first(
        'SELECT 1 FROM places WHERE id = ? AND game_id = ? AND deleted_at IS NOT NULL',
        parentId,
        gameId,
      ));
    if (parentId && !isGone && !places.some(({ id }) => id === parentId)) {
      throw new ValidationError('The place it is in is no longer here.');
    }
    if (self && parentId && isInside(parentId, self, places)) {
      throw new ValidationError('A place can’t be inside itself.');
    }
    const twin = places.find(
      (place) => place.id !== self && place.parentId === parentId && sameName(place.name, details.name),
    );
    if (twin) throw new ValidationError(`There's already a ${twin.name} here.`);
    return details;
  }

  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      await sql.run(
        'UPDATE places SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  async function insert(sql: Sql, gameId: string, input: PlaceDetails): Promise<string> {
    const playthrough = await ensurePlaythrough(sql, gameId, tools);
    const details = await check(sql, gameId, input, null);
    return insertPlace(sql, tools, { gameId, playthroughId: playthrough.id }, details);
  }

  return {
    list: (gameId: string): Promise<Place[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        return (await readPlaces(sql, gameId)).map((place) => hider('place', place));
      }),

    /** With its hidden parts, once the player asks to see them. */
    reveal: (gameId: string, id: string): Promise<Place | null> =>
      db.read(async (sql) => (await readPlaces(sql, gameId)).find((place) => place.id === id) ?? null),

    /** For adding one as part of a larger save. */
    addIn: insert,
    add: (gameId: string, input: PlaceDetails): Promise<string> =>
      db.transaction((sql) => insert(sql, gameId, input)),

    /** Everything linked to it follows, because links use the id. */
    edit: (gameId: string, id: string, input: PlaceDetails): Promise<void> =>
      db.transaction(async (sql) => {
        const details = await check(sql, gameId, input, id);
        const before = await sql.first<{ name: string }>('SELECT name FROM places WHERE id = ?', id);
        await sql.run(
          `UPDATE places SET name = ?, aliases = coalesce(?, aliases), parent_id = ?, notes = ?, updated_at = ?,
             version = version + 1
           WHERE id = ? AND game_id = ?`,
          details.name,
          details.aliases ? JSON.stringify(details.aliases) : null,
          details.parentId,
          details.notes,
          now().toISOString(),
          id,
          gameId,
        );
        await followRename(sql, gameId, before?.name ?? '', details.name, now().toISOString());
      }),

    /** Puts it in another place, or in none. Only that, so a hidden name stays as it is. */
    move: (id: string, parentId: string | null): Promise<void> =>
      db.transaction(async (sql) => {
        const row = await sql.first<{ game_id: string; name: string }>(
          'SELECT game_id, name FROM places WHERE id = ? AND deleted_at IS NULL',
          id,
        );
        if (!row) throw new ValidationError('That place is no longer here.');
        await check(sql, row.game_id, { name: row.name, parentId, notes: null }, id);
        await sql.run(
          'UPDATE places SET parent_id = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          parentId,
          now().toISOString(),
          id,
        );
      }),

    /** What was written there stays, without a place, until it is restored. */
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),
  };
}

export type PlaceRepository = ReturnType<typeof createPlaceRepository>;
