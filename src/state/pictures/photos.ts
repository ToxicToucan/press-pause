/** Picking photos, making them smaller, and showing the saved ones. */

import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import { getImageAsync } from 'expo-clipboard';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';

import { ValidationError } from '@/domain/basics/errors';
import {
  cropOf,
  fittingOf,
  photoIdOf,
  type Crop,
  type Fitting,
  type Photo,
  type Size,
} from '@/domain/pictures/picture';

import type { Journal } from '@/storage/journal';

import { useJournal } from '@/state/journal-context';
import { reachPicture } from '@/state/ask-web';
import { setOrigin } from './photo-album';

/** Wide enough for the banner on an open phone, small enough for a library full of them. */
const longestSide = 1200;

/** A map is looked at up close, so it keeps small letters readable. */
export const mapSide = 2400;

export type ShownPhoto = Omit<Photo, 'data'> & {
  uri: string;
  crop: Crop;
  fitting: Fitting;
};

type Loaded = Omit<ShownPhoto, 'crop' | 'fitting'>;

/** For lists. Sharp on a cover, and about a tenth of the letters. */
const smallSide = 480;

type PhotoSize = 'full' | 'small';

/** A saved photo never changes, so it is read once. The oldest go when there are many. */
const kept = { full: new Map<string, Loaded>(), small: new Map<string, Loaded>() };
const mostKept = { full: 12, small: 200 };

const toLoaded = ({ data, width, height }: Photo): Loaded => ({
  uri: `data:image/jpeg;base64,${data}`,
  width,
  height,
});

/** Smaller copies are made one at a time, so a long shelf of new photos stays smooth. */
let making: Promise<unknown> = Promise.resolve();

/**
 * A small version of a photo, for lists and covers. It is made the first time it is needed and kept from
 * then on. They are made one after another, because several large photos at once can fill the memory of a
 * phone.
 */
async function loadSmall({ photos }: Journal, id: string): Promise<Loaded | null> {
  const found = await photos.findSmall(id);
  if (!found) return null;
  if (found.isSmall || Math.max(found.width, found.height) <= smallSide) return toLoaded(found);
  const made = making.then(async () => {
    const { data } = await shrink({ ...toLoaded(found) }, smallSide);
    await photos.saveSmall(id, data);
    // The size stays that of the photo, because only its shape is used.
    return toLoaded({ ...found, data });
  });
  making = made.catch(() => undefined);
  // The photo itself is a fine stand-in when that fails.
  return made.catch(() => toLoaded(found));
}

async function load(journal: Journal, id: string, size: PhotoSize): Promise<Loaded | null> {
  if (size === 'small') return loadSmall(journal, id);
  const found = await journal.games.findPhoto(id);
  return found && toLoaded(found);
}

const isKept = (id: string, size: PhotoSize) => kept[size].has(id);

function keep(id: string, size: PhotoSize, photo: Loaded) {
  if (!isKept(id, size) && kept[size].size >= mostKept[size]) kept[size].delete([...kept[size].keys()][0]);
  kept[size].set(id, photo);
}

/** The page has come to rest by then, and what is in sight has its own pictures. */
const readyAfter = 1200;

/** Reads the small pictures of what is about to be opened, so it doesn't open with empty covers. */
export function useReadyPhotos(codes: (string | null)[]) {
  const journal = useJournal();
  const ids = codes.map(photoIdOf).filter(Boolean).join();
  useEffect(() => {
    if (!ids) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      // One after another, so a tap meanwhile never waits for more than one of them.
      for (const id of ids.split(',')) {
        if (stopped) return;
        if (isKept(id, 'small')) continue;
        const photo = await load(journal, id, 'small').catch(() => null);
        if (photo) keep(id, 'small', photo);
      }
    }, readyAfter);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [journal, ids]);
}

/** The photo in a picture code. `undefined` while loading, null when there is none. */
export function usePhoto(code: string | null, size: PhotoSize = 'full'): ShownPhoto | null | undefined {
  const journal = useJournal();
  const id = photoIdOf(code);
  const [loaded, setLoaded] = useState<{ id: string; photo: Loaded | null }>();
  // Held on to while it is shown, because others can push it out of `kept` meanwhile.
  const ready = useMemo(() => (id ? kept[size].get(id) : undefined), [id, size]);
  useEffect(() => {
    if (!id || ready) return;
    let stopped = false;
    // Someone else can have read it since this was drawn, such as `useReadyPhotos`.
    const reading = Promise.resolve(kept[size].get(id) ?? load(journal, id, size));
    reading
      .catch(() => null)
      .then((photo) => {
        if (photo) keep(id, size, photo);
        if (!stopped) setLoaded({ id, photo });
      });
    return () => {
      stopped = true;
    };
  }, [journal, id, size, ready]);
  if (!id) return null;
  const photo = ready ?? (loaded?.id === id ? loaded.photo : undefined);
  return photo && { ...photo, crop: cropOf(code), fitting: fittingOf(code) };
}

/** Lets the player pick or take a picture. Null when they changed their mind. */
async function pickFile(from: 'library' | 'camera') {
  if (from === 'camera' && !(await requestCameraPermissionsAsync()).granted) {
    throw new ValidationError('The camera is off for this app. You can turn it on in the Settings app.');
  }
  const picked = await (from === 'camera' ? launchCameraAsync : launchImageLibraryAsync)({
    mediaTypes: 'images',
    exif: false,
  });
  return picked.canceled ? null : picked.assets[0];
}

/** Opens the photo library or the camera. Null when the player backs out. Returns a small JPEG. */
export async function pickPhoto(from: 'library' | 'camera', longest?: number): Promise<Photo | null> {
  const first = await pickFile(from);
  if (!first) return null;
  const photo = await shrink(first, longest);
  if (from === 'camera') setOrigin(photo, { uri: first.uri });
  else if (first.assetId) setOrigin(photo, { assetId: first.assetId });
  return photo;
}

/** Where a picture is that only gets read. It keeps its full size, because the words in it are small. */
export const pickToRead = async (from: 'library' | 'camera'): Promise<string | null> =>
  (await pickFile(from))?.uri ?? null;

/**
 * Opens an ordinary image search in a browser over the app. The app itself reads
 * nothing from it: the player copies a picture there and pastes it here.
 */
export async function searchForPicture(words: string): Promise<void> {
  await openBrowserAsync(`https://www.google.com/search?udm=2&q=${encodeURIComponent(words)}`);
}

/** Throws away the copy that was only read. The one in Photos stays. */
export function dropRead(address: string) {
  // Only the picker's own copy, never a file that is somewhere else.
  if (!address.startsWith(Paths.cache.uri)) return;
  try {
    new File(address).delete();
  } catch {
    // iOS clears that folder by itself in time.
  }
}

/** The picture that was copied on the phone. */
async function copiedPicture() {
  const copied = await getImageAsync({ format: 'jpeg', jpegQuality: 0.95 });
  if (!copied) {
    throw new ValidationError(
      'There is no picture to paste. Hold a picture on a web page and tap Copy first.',
    );
  }
  return copied;
}

export const pasteToRead = async (): Promise<string> => (await copiedPicture()).data;

/** The picture the player copied. */
export async function pastePhoto(longest?: number): Promise<Photo> {
  const copied = await copiedPicture();
  const photo = await shrink({ uri: copied.data, ...copied.size }, longest);
  setOrigin(photo, { uri: copied.data });
  return photo;
}

/** The same photo a quarter turn to the right, for one that was taken of a box lying down. */
export async function turnPhoto({ uri }: ShownPhoto): Promise<Photo> {
  const turned = await ImageManipulator.manipulate(uri).rotate(90).renderAsync();
  return toPhoto(turned);
}

/** A cover from the lookup, saved so that it shows without a connection. */
export const downloadPhoto = async (address: string): Promise<Photo> =>
  shrink({ uri: await reachPicture(address), width: 0, height: 0 });

/** A picture another app shared. It is still in its first size. `name` is what it was called there. */
export async function readSharedPicture(address: string, longest?: number, name?: string): Promise<Photo> {
  const photo = await shrink({ uri: address, width: 0, height: 0 }, longest);
  setOrigin(photo, { uri: address, name });
  return photo;
}

/** A size of 0 means nobody knows it yet, as for a picture from the web. */
async function shrink({ uri, width, height }: Size & { uri: string }, longest = longestSide): Promise<Photo> {
  const fit = (size: Size) => (size.width > size.height ? { width: longest } : { height: longest });
  const isBig = (size: Size) => Math.max(size.width, size.height) > longest;
  const context = ImageManipulator.manipulate(uri);
  if (isBig({ width, height })) context.resize(fit({ width, height }));
  let image = await context.renderAsync();
  if (isBig(image)) image = await ImageManipulator.manipulate(image).resize(fit(image)).renderAsync();
  return toPhoto(image);
}

/** A picture as the journal keeps it. */
async function toPhoto(image: ImageRef): Promise<Photo> {
  // Saving it again also leaves out where and when it was taken.
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error('The photo came back empty.');
  return { data: base64, width: image.width, height: image.height };
}
