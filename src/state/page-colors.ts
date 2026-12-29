/** Finds the main colors of a cover, for pages that take them on. */

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { useEffect } from 'react';

import type { Game } from '@/domain/games/game';
import { photoIdOf } from '@/domain/pictures/picture';
import type { Journal } from '@/storage/journal';
import { readCover, type CoverColors } from '@/theme/cover-colors';

import { useJournal } from './journal-context';

/** Reads the colors of a saved photo from a tiny copy of it. Nothing leaves the phone. */
async function readPhotoColors(data: string): Promise<CoverColors> {
  const image = await ImageManipulator.manipulate(`data:image/jpeg;base64,${data}`)
    .resize({ width: 48, height: 64 })
    .renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  if (!base64) throw new Error('The photo came back empty.');
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  return readCover(decode(bytes, { useTArray: true }).data);
}

/** A photo that can't be read is tried once, and its page keeps the theme. */
const tried = new Set<string>();

async function saveColors({ photos }: Journal, pictureId: string) {
  const photo = await photos.findSmall(pictureId);
  if (photo) await photos.saveColors(pictureId, JSON.stringify(await readPhotoColors(photo.data)));
}

/** Works out the colors of a photo cover the first time a page asks for them. */
export function useReadCover(game: Game | null | undefined, wanted: boolean) {
  const journal = useJournal();
  const pictureId = wanted && game && game.coverColors === null ? photoIdOf(game.cover) : null;
  useEffect(() => {
    if (!pictureId || tried.has(pictureId)) return;
    tried.add(pictureId);
    saveColors(journal, pictureId).catch(() => undefined);
  }, [journal, pictureId]);
}
