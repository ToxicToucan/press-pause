/** The pictures in the journal, what they are about, and clearing out those nothing uses. */

import { inOrder } from '@/domain/basics/order';
import { ValidationError } from '@/domain/basics/errors';
import { nameWhenHidden } from '@/domain/journal/hidden';
import type { GamePhoto, PhotoOwner, StoredPicture } from '@/domain/pictures/photo';
import type { Photo } from '@/domain/pictures/picture';

import type { Database, Sql } from './database';
import { pictureIn, unusedPicture } from './games';
import type { RecordTools } from './record-tools';
import { currentRunOf, inCurrentRun, notInDeletedRun } from './run-sql';
import { readHider } from './hidden';

const longestDescription = 1_000;

const selectPhotos = `
  SELECT id, game_id AS gameId, person_id AS personId, place_id AS placeId, entry_id AS entryId,
    is_controls, picture_id AS pictureId, description, created_at AS createdAt
  FROM photos WHERE deleted_at IS NULL AND ${inCurrentRun('photos')}`;

type PhotoRow = Omit<GamePhoto, 'hidden' | 'isControls'> & { is_controls: number };
const toPhoto = ({ is_controls: isControls, ...photo }: PhotoRow): GamePhoto => ({
  ...photo,
  ...(isControls === 1 && { isControls: true }),
  hidden: [],
});

/** Adds a photo inside a transaction that is open already. */
export async function insertPhoto(
  sql: Sql,
  { now, newId }: RecordTools,
  gameId: string,
  owner: PhotoOwner,
  photo: Photo,
): Promise<string> {
  const id = newId();
  const pictureId = newId();
  const at = now().toISOString();
  await sql.run(
    'INSERT INTO pictures (id, data, width, height, created_at) VALUES (?, ?, ?, ?, ?)',
    pictureId,
    photo.data,
    photo.width,
    photo.height,
    at,
  );
  await sql.run(
    `INSERT INTO photos (id, game_id, person_id, place_id, entry_id, picture_id, created_at, updated_at,
       is_controls, playthrough_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8, CASE ?8 WHEN 0 THEN ${currentRunOf('?2')} END)`,
    id,
    gameId,
    owner.personId,
    owner.placeId,
    owner.entryId,
    pictureId,
    at,
    Number(owner.isControls ?? false),
  );
  return id;
}

/**
 * How large a picture is. `octet_length` knows it from the start of the row, where `length` would read
 * the whole photo to count its letters. They are the same here, because base64 has only plain letters.
 */
const bytesOf = 'octet_length(pictures.data) + coalesce(octet_length(pictures.small), 0)';

type UseRow = {
  id: string;
  bytes: number;
  game_id: string;
  game_title: string;
  photo_id: string | null;
  person_id: string | null;
  map_id: string | null;
  /** What the photo shows, who the portrait is of, or what the map is called. */
  words: string | null;
  kind: string | null;
  use: StoredPicture['use'];
  other_run: number;
};

/** Who may see it: a cover shows in every playthrough, the rest only in its own. */
const usesAs = (
  use: StoredPicture['use'],
  from: string,
  on: string,
  columns: string,
  table?: 'people' | 'maps' | 'photos',
) => `
  SELECT pictures.id, ${bytesOf} AS bytes,
    games.id AS game_id, games.title AS game_title, ${columns}, '${use}' AS use,
    ${table ? `NOT ${inCurrentRun(table)}` : '0'} AS other_run
  FROM pictures ${from} WHERE games.deleted_at IS NULL AND ${on}
    ${table ? `AND (${table}.playthrough_id IS NULL OR ${notInDeletedRun(table)})` : ''}`;

/**
 * Every picture in the journal and each thing that uses it. A new use has to be added here, or its
 * pictures are thought to be left over.
 */
async function readStored(sql: Sql): Promise<{ pictures: StoredPicture[]; deletedBytes: number }> {
  const none = 'NULL AS photo_id, NULL AS person_id, NULL AS map_id, NULL AS words, NULL AS kind';
  const rows = await sql.all<UseRow>(
    [
      usesAs('cover', 'JOIN games', `pictures.id = ${pictureIn('games.cover')}`, none),
      usesAs('banner', 'JOIN games', `pictures.id = ${pictureIn('games.banner')}`, none),
      usesAs('spine', 'JOIN games', `pictures.id = ${pictureIn('games.spine')}`, none),
      usesAs(
        'portrait',
        `JOIN people ON pictures.id = ${pictureIn('people.portrait')} JOIN games ON games.id = people.game_id`,
        'people.deleted_at IS NULL',
        'NULL AS photo_id, people.id AS person_id, NULL AS map_id, people.name AS words, people.kind AS kind',
        'people',
      ),
      usesAs(
        'map',
        'JOIN maps ON maps.picture_id = pictures.id JOIN games ON games.id = maps.game_id',
        'maps.deleted_at IS NULL',
        'NULL AS photo_id, NULL AS person_id, maps.id AS map_id, maps.name AS words, NULL AS kind',
        'maps',
      ),
      usesAs(
        'photo',
        'JOIN photos ON photos.picture_id = pictures.id JOIN games ON games.id = photos.game_id',
        'photos.deleted_at IS NULL',
        'photos.id AS photo_id, NULL AS person_id, NULL AS map_id, photos.description AS words, NULL AS kind',
        'photos',
      ),
    ].join(' UNION ALL '),
  );
  const hider = await readHider(sql);
  const labels = await sql.all<{ record_id: string; label: string | null }>(
    'SELECT record_id, label FROM hidden_parts',
  );
  const pictures = new Map<string, StoredPicture>();
  for (const row of rows) {
    const name = {
      cover: 'Cover',
      banner: 'Banner',
      spine: 'Spine',
      portrait: 'Portrait',
      photo: 'Photo',
      map: 'Map',
    }[row.use];
    // A photo that is also a cover or a portrait is in use, so it is listed as that.
    const known = pictures.get(row.id);
    const owner = row.photo_id ?? row.person_id ?? row.map_id;
    const kind = row.photo_id ? 'photo' : row.map_id ? 'map' : 'person';
    const wordsHidden = owner !== null && hider.hides(kind, owner, row.photo_id ? 'description' : 'name');
    const isHidden = owner !== null && hider.hides(kind, owner, row.person_id ? 'portrait' : 'picture');
    // Its own playthrough says more about it than another one could.
    if (known && !known.inOtherRun) {
      // Seen in this playthrough already, so another one has nothing left to give away.
      if (row.other_run) continue;
      // Hidden in one place is hidden here, because one picture stands for all of them.
      known.isHidden ||= isHidden;
      continue;
    }
    if (row.other_run) {
      pictures.set(row.id, {
        id: row.id,
        bytes: row.bytes,
        gameId: row.game_id,
        use: row.use,
        photoId: row.photo_id,
        personId: row.person_id,
        mapId: row.map_id,
        title: name,
        about: `Another playthrough · ${row.game_title}`,
        isHidden: true,
        inOtherRun: true,
      });
      continue;
    }
    const label = labels.find(({ record_id: id }) => id === owner)?.label ?? null;
    const words = !wordsHidden
      ? row.words
      : row.person_id
        ? nameWhenHidden(row.kind === 'group' ? 'group' : 'person', label)
        : row.map_id
          ? nameWhenHidden('map', label)
          : label;
    pictures.set(row.id, {
      id: row.id,
      bytes: row.bytes,
      gameId: row.game_id,
      use: row.use,
      photoId: row.photo_id,
      personId: row.person_id,
      mapId: row.map_id,
      title: words ?? (isHidden ? 'Hidden photo' : name),
      about: words ? `${name} · ${row.game_title}` : row.game_title,
      isHidden,
      inOtherRun: false,
    });
  }
  const all = await sql.first<{ bytes: number }>(
    `SELECT coalesce(sum(${bytesOf}), 0) AS bytes FROM pictures WHERE NOT (${unusedPicture})`,
  );
  const list = [...pictures.values()].sort((a, b) => b.bytes - a.bytes || inOrder(a.id, b.id));
  return {
    pictures: list,
    deletedBytes: (all?.bytes ?? 0) - list.reduce((sum, { bytes }) => sum + bytes, 0),
  };
}

/** Everything the app can do with photos. */
export function createPhotoRepository(db: Database, tools: RecordTools) {
  const { now } = tools;
  const setAllDeleted = (ids: string[], deleted: boolean): Promise<void> =>
    db.transaction(async (sql) => {
      const at = now().toISOString();
      for (const id of ids) {
        await sql.run(
          'UPDATE photos SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          deleted ? at : null,
          at,
          id,
        );
      }
    });
  return {
    /** Every photo of a game, newest first. The pictures themselves are read one at a time. */
    list: (gameId: string): Promise<GamePhoto[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const photos = await sql.all<PhotoRow>(
          `${selectPhotos} AND game_id = ? ORDER BY created_at DESC, id`,
          gameId,
        );
        return photos.map((photo) => hider('photo', toPhoto(photo)));
      }),

    /** With the picture, once the player asks to see it. */
    reveal: (id: string): Promise<GamePhoto | null> =>
      db.read(async (sql) => {
        const photo = await sql.first<PhotoRow>(`${selectPhotos} AND id = ?`, id);
        return photo && toPhoto(photo);
      }),

    add: (gameId: string, owner: PhotoOwner, photo: Photo): Promise<string> =>
      db.transaction((sql) => insertPhoto(sql, tools, gameId, owner, photo)),

    describe: (id: string, typed: string): Promise<void> =>
      db.transaction((sql) => {
        const text = typed.trim();
        if (Array.from(text).length > longestDescription) {
          throw new ValidationError('Keep it under 1,000 characters.');
        }
        return sql.run(
          'UPDATE photos SET description = ?, updated_at = ?, version = version + 1 WHERE id = ?',
          text || null,
          now().toISOString(),
          id,
        );
      }),

    /** Only takes this one away. A cover or portrait made from it keeps its picture. */
    remove: (id: string) => setAllDeleted([id], true),
    restore: (id: string) => setAllDeleted([id], false),

    removeAll: (ids: string[]) => setAllDeleted(ids, true),
    restoreAll: (ids: string[]) => setAllDeleted(ids, false),

    /** The smaller copy for lists, or the photo itself while there is none. */
    findSmall: (pictureId: string): Promise<(Photo & { isSmall: boolean }) | null> =>
      db.read(async (sql) => {
        const row = await sql.first<Photo & { is_small: number }>(
          `SELECT coalesce(small, data) AS data, width, height, small IS NOT NULL AS is_small
           FROM pictures WHERE id = ?`,
          pictureId,
        );
        return row && { data: row.data, width: row.width, height: row.height, isSmall: row.is_small === 1 };
      }),

    saveSmall: (pictureId: string, data: string): Promise<void> =>
      db.quietTransaction((sql) => sql.run('UPDATE pictures SET small = ? WHERE id = ?', data, pictureId)),

    /** Not quiet, because a page waiting for its colors changes when they are here. */
    saveColors: (pictureId: string, colors: string): Promise<void> =>
      db.transaction((sql) => sql.run('UPDATE pictures SET colors = ? WHERE id = ?', colors, pictureId)),

    /** Every picture in use, largest first, and how much the deleted ones still take. */
    stored: (): Promise<{ pictures: StoredPicture[]; deletedBytes: number }> => db.read(readStored),

    /** How much room pictures take up, covers included. */
    room: (): Promise<{ count: number; bytes: number }> =>
      db.read(async (sql) => {
        const row = await sql.first<{ count: number; letters: number }>(
          `SELECT count(*) AS count, coalesce(sum(${bytesOf}), 0) AS letters FROM pictures`,
        );
        return { count: row?.count ?? 0, bytes: row?.letters ?? 0 };
      }),
  };
}

export type PhotoRepository = ReturnType<typeof createPhotoRepository>;
