/** Reads what the share extension left for the app. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';

import { toParcel, type Parcel } from '@/domain/files/shared-in';

declare class ShareIn extends NativeModule {
  collect(folder: string): Promise<void>;
}

/** From modules/share-in. Null where the app was built without it, such as Expo Go. */
const shareIn = requireOptionalNativeModule<ShareIn>('ShareIn');

/** Whether the app is in the share sheet of other apps. */
export const canShareIn = shareIn !== null;

const list = 'item.json';
/** The same file once the player is done with it. It stays until the app starts again, so Undo works. */
const doneList = 'done.json';

const folder = () => new Directory(Paths.document, 'shared-in');
let isTidy = false;

/** Everything that waits for a game. The pictures come with their whole address. */
export async function readParcels(): Promise<Parcel[]> {
  if (!shareIn) return [];
  // What can't be fetched now is still there the next time.
  await shareIn.collect(folder().uri).catch(() => undefined);
  if (!folder().exists) return [];
  const parcels: Parcel[] = [];
  for (const place of folder().list()) {
    if (!(place instanceof Directory)) continue;
    if (!isTidy && new File(place, doneList).exists) {
      place.delete();
      continue;
    }
    const file = new File(place, list);
    if (!file.exists) continue;
    try {
      const parcel = toParcel(JSON.parse(await file.text()));
      if (!parcel) continue;
      parcels.push({
        ...parcel,
        pictures: parcel.pictures.map((name) => new File(place, name).uri),
        names: Object.fromEntries(
          Object.entries(parcel.names ?? {}).map(([name, called]) => [new File(place, name).uri, called]),
        ),
      });
    } catch {
      // Half a file is nothing to show, and it doesn't stand in the way of the others.
    }
  }
  isTidy = true;
  return parcels;
}

export function setParcelDone(id: string, done: boolean): void {
  if (!shareIn) return;
  const file = new File(folder(), id, done ? list : doneList);
  if (file.exists) file.rename(done ? doneList : list);
}
