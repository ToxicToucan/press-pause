/** Also puts pictures in an album in Photos, when the player turned that on. */

import { File, Paths } from 'expo-file-system';
import {
  Album,
  Asset,
  AssetField,
  getPermissionsAsync,
  Query,
  requestPermissionsAsync,
} from 'expo-media-library';
import { Image, Platform } from 'react-native';

import { appInfo } from '@/config/app-info';
import type { Photo } from '@/domain/pictures/picture';
import type { Journal } from '@/storage/journal';

import { withTimeout } from '@/state/with-timeout';

/** The browser has no Photos app. */
export const canUseAlbum = Platform.OS === 'ios';

/** Where a picture came from: one that is in Photos already, or a file or data address in its first size. */
type Origin = { assetId: string } | { uri: string; name?: string };

const origins = new WeakMap<Photo, Origin>();

export const setOrigin = (photo: Photo, origin: Origin) => origins.set(photo, origin);

type Access = { accessPrivileges?: 'all' | 'limited' | 'none' };
/** iOS lets an app make an album, or find its own again, only with full access. */
const isFull = ({ accessPrivileges }: Access) => accessPrivileges === 'all';

export const canReachAlbum = async (): Promise<boolean> => isFull(await getPermissionsAsync());

/** The iPhone asks only the first time. After that it is a switch in its Settings app. */
export const askForAlbum = async (): Promise<boolean> => isFull(await requestPermissionsAsync());

const isWritten = (uri: string) => uri.startsWith('data:');

/** Photos only takes files. */
async function addCopy(uri: string): Promise<Asset> {
  if (!isWritten(uri)) return Asset.create(uri);
  const file = new File(Paths.cache, `album-${Date.now()}.jpg`);
  file.create({ overwrite: true });
  try {
    file.write(uri.slice(uri.indexOf(',') + 1), { encoding: 'base64' });
    return await Asset.create(file.uri);
  } finally {
    file.delete();
  }
}

const stem = (name: string) => name.replace(/\.\w+$/, '').toLowerCase();

/**
 * The picture in Photos that another app shared, if it came from there. A name alone isn't enough,
 * because every iPhone counts IMG_0001 and on, so the files have to be the same.
 */
async function findShared(uri: string, name: string): Promise<Asset | null> {
  const { width, height } = await Image.getSize(uri);
  const sides = [width, height];
  const alike = await new Query()
    .within(AssetField.WIDTH, sides)
    .within(AssetField.HEIGHT, sides)
    .exeForMetadata();
  const named = alike.filter(({ filename }) => filename && stem(filename) === stem(name)).slice(0, 3);
  if (named.length === 0) return null;
  const print = await new File(uri).digest('MD5');
  for (const { id } of named) {
    const asset = new Asset(id);
    if ((await new File(await asset.getUri()).digest('MD5')) === print) return asset;
  }
  return null;
}

/** The picture as the journal keeps it, for when nothing better is known. */
const copyFromJournal = (photo: Photo) => addCopy(`data:image/jpeg;base64,${photo.data}`);

/**
 * The photo as the Photos app knows it, to put it in the album. One that is in Photos already is only added
 * to the album, so there is no second copy.
 */
async function toAsset(photo: Photo): Promise<Asset> {
  const origin = origins.get(photo);
  if (!origin) return copyFromJournal(photo);
  // The picker gives Apple's own name for it, and the album wants an address.
  if ('assetId' in origin) return new Asset(`ph://${origin.assetId}`);
  const { uri, name } = origin;
  // Looking is only there to avoid a second copy, so it may fail.
  const found = name
    ? await withTimeout(5, 'Finding a shared picture', findShared(uri, name)).catch(() => null)
    : null;
  return found ?? addCopy(uri);
}

/** Puts pictures in the album, which is made when it isn't there. */
async function add(photos: Photo[]): Promise<void> {
  // An album made with pictures in it says nothing when iOS can't find them. Adding them after does.
  const album = (await Album.get(appInfo.name)) ?? (await Album.create(appInfo.name, []));
  for (const photo of photos) {
    const asset = await toAsset(photo);
    try {
      await album.add([asset]);
    } catch (problem) {
      const origin = origins.get(photo);
      if (!origin || !('assetId' in origin)) throw problem;
      // The picker showed one that Photos doesn't hand out, such as a picture from a shared album.
      await album.add([await copyFromJournal(photo)]);
    }
  }
}

/** One at a time, or two at once would each make an album. */
let last: Promise<unknown> = Promise.resolve();

/**
 * Puts pictures that were just saved in the album too, when that is on. Gives back `message`, with a
 * word added when they didn't get there. It never fails, because the journal has them already.
 */
export async function alsoInAlbum(journal: Journal, photos: Photo[], message: string): Promise<string> {
  try {
    if (!canUseAlbum || (await journal.settings.get('photoAlbum')) !== 'on') return message;
    const adding = last.then(() =>
      withTimeout(5 + 5 * photos.length, 'Adding to the Photos album', add(photos)),
    );
    last = adding.catch(() => undefined);
    await adding;
    return message;
  } catch {
    return `${message}, but not to your Photos album`;
  }
}
