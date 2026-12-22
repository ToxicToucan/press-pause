import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { ValidationError } from '@/domain/errors';
import { cropOf, photoIdOf, type Crop, type Photo } from '@/domain/picture';

import { useJournal } from './journal-provider';

/** Wide enough for the banner on an open phone, small enough for a library full of them. */
const longestSide = 1200;

export type ShownPhoto = Omit<Photo, 'data'> & { uri: string; crop: Crop };

type Loaded = Omit<ShownPhoto, 'crop'>;

/** A saved photo never changes, so it is read once. The oldest go when there are many. */
const kept = new Map<string, Loaded>();
const mostKept = 60;

/** The photo in a picture code. `undefined` while loading, null when there is none. */
export function usePhoto(code: string | null): ShownPhoto | null | undefined {
  const { games } = useJournal();
  const id = photoIdOf(code);
  const [loaded, setLoaded] = useState<{ id: string; photo: Loaded | null }>();
  useEffect(() => {
    if (!id || kept.has(id)) return;
    let stopped = false;
    games
      .findPhoto(id)
      .catch(() => null)
      .then((found) => {
        const photo = found && {
          uri: `data:image/jpeg;base64,${found.data}`,
          width: found.width,
          height: found.height,
        };
        if (photo) {
          if (kept.size >= mostKept) kept.delete([...kept.keys()][0]);
          kept.set(id, photo);
        }
        if (!stopped) setLoaded({ id, photo });
      });
    return () => {
      stopped = true;
    };
  }, [games, id]);
  if (!id) return null;
  const photo = kept.get(id) ?? (loaded?.id === id ? loaded.photo : undefined);
  return photo && { ...photo, crop: cropOf(code) };
}

/** Opens the photo library or the camera. Null when the player backs out. Returns a small JPEG. */
export async function pickPhoto(from: 'library' | 'camera'): Promise<Photo | null> {
  if (from === 'camera' && !(await requestCameraPermissionsAsync()).granted) {
    throw new ValidationError('The camera is off for this app. You can turn it on in the Settings app.');
  }
  const picked = await (from === 'camera' ? launchCameraAsync : launchImageLibraryAsync)({
    mediaTypes: 'images',
    exif: false,
  });
  if (picked.canceled) return null;

  const { uri, width, height } = picked.assets[0];
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > longestSide) {
    context.resize(width > height ? { width: longestSide } : { height: longestSide });
  }
  // Saving it again also leaves out where and when it was taken.
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error('The photo came back empty.');
  return { data: base64, width: image.width, height: image.height };
}
