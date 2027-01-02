/** The folder for backups that the player picked, and what the phone remembers about it. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';

declare class BackupFolder extends NativeModule {
  /** Blocked means that iOS kept the folder to itself, as it does for some sideloaded apps. */
  pick(): Promise<'picked' | 'cancelled' | 'blocked'>;
  /** What it is called and whether it can be reached. Null when none was picked on this phone. */
  look(): Promise<{ isOpen: boolean; name?: string } | null>;
  forget(): Promise<void>;
  /** Every file in it, also those that only iCloud has right now. */
  list(): Promise<{ name: string; size: number }[]>;
  /** Copies a file of the app into it, and says how large it is there. */
  put(file: string, name: string): Promise<number>;
  remove(name: string): Promise<void>;
}

/** From modules/backup-folder. Null where the app was built without it, such as Expo Go and Android. */
export const backupFolder = requireOptionalNativeModule<BackupFolder>('BackupFolder');

/** The last copy that got there: which of the copies on the phone it was made from, and when. */
export type FolderMark = { copyId: number; at: string };

/**
 * Beside the journal and not in it. It is only about this phone, and a backup would take it to another one.
 */
const markFile = () => new File(Paths.document, 'backup-folder.json');

export async function readMark(): Promise<FolderMark | null> {
  try {
    const { copyId, at } = JSON.parse(await markFile().text());
    return typeof copyId === 'number' && !Number.isNaN(Date.parse(at)) ? { copyId, at } : null;
  } catch {
    return null;
  }
}

export async function writeMark(mark: FolderMark | null): Promise<void> {
  const file = markFile();
  if (mark) await file.write(JSON.stringify(mark));
  else if (file.exists) file.delete();
}
