import { ValidationError } from '@/domain/errors';
import type { GamePhoto, PhotoOwner } from '@/domain/photo';
import type { Photo } from '@/domain/picture';

import type { Database } from './database';
import type { RecordTools } from './games';
import { readHider } from './hidden';

const longestDescription = 1_000;

const selectPhotos = `
  SELECT id, game_id AS gameId, person_id AS personId, place_id AS placeId, entry_id AS entryId,
    picture_id AS pictureId, description, created_at AS createdAt
  FROM photos WHERE deleted_at IS NULL`;

export function createPhotoRepository(db: Database, { now, newId }: RecordTools) {
  const setDeleted = (id: string, deleted: boolean): Promise<void> =>
    db.transaction((sql) => {
      const at = now().toISOString();
      return sql.run(
        'UPDATE photos SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?',
        deleted ? at : null,
        at,
        id,
      );
    });

  return {
    /** Every photo of a game, newest first. The pictures themselves are read one at a time. */
    list: (gameId: string): Promise<GamePhoto[]> =>
      db.read(async (sql) => {
        const hider = await readHider(sql, gameId);
        const photos = await sql.all<Omit<GamePhoto, 'hidden'>>(
          `${selectPhotos} AND game_id = ? ORDER BY created_at DESC, id`,
          gameId,
        );
        return photos.map((photo) => hider('photo', { ...photo, hidden: [] }));
      }),

    /** With the picture, once the player asks to see it. */
    reveal: (id: string): Promise<GamePhoto | null> =>
      db.read(async (sql) => {
        const photo = await sql.first<Omit<GamePhoto, 'hidden'>>(`${selectPhotos} AND id = ?`, id);
        return photo && { ...photo, hidden: [] };
      }),

    add: (gameId: string, owner: PhotoOwner, photo: Photo): Promise<string> =>
      db.transaction(async (sql) => {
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
          `INSERT INTO photos (id, game_id, person_id, place_id, entry_id, picture_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          gameId,
          owner.personId,
          owner.placeId,
          owner.entryId,
          pictureId,
          at,
          at,
        );
        return id;
      }),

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
    remove: (id: string) => setDeleted(id, true),
    restore: (id: string) => setDeleted(id, false),

    /** How much room pictures take up, covers included. */
    room: (): Promise<{ count: number; bytes: number }> =>
      db.read(async (sql) => {
        const row = await sql.first<{ count: number; letters: number }>(
          'SELECT count(*) AS count, coalesce(sum(length(data)), 0) AS letters FROM pictures',
        );
        return { count: row?.count ?? 0, bytes: row?.letters ?? 0 };
      }),
  };
}

export type PhotoRepository = ReturnType<typeof createPhotoRepository>;
