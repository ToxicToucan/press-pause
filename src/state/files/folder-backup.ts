/**
 * The backup that saves itself: once a day, when something changed, a file goes to a folder the player
 * picked. It is made from the copy of that day on the phone, so writing in the app never waits for it.
 */

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { appInfo } from '@/config/app-info';
import { today } from '@/domain/basics/dates';
import { Listeners } from '@/domain/basics/listeners';
import { folderCopiesToDrop, nameOfFolderCopy } from '@/domain/files/folder-copies';
import type { Journal } from '@/storage/journal';

import { autoCopies } from './auto-copies';
import { makeBackupFile } from './backup-files';
import { backupFolder, readMark, writeMark } from './backup-folder';
import { pdfsInBackup } from './pdfs-in-backup';

/** How it is going. `last` is when the newest copy got there, or null when none did yet. */
export type FolderBackup =
  | { is: 'off' }
  | { is: 'on' | 'working'; folder: string; last: string | null }
  /** The folder is gone or can't be opened. */
  | { is: 'lost'; last: string | null }
  /** The folder is there, and the copy didn't get into it. */
  | { is: 'failed'; folder: string; last: string | null };

/** Whether this build can keep a folder at all. */
export const canBackUpByItself = backupFolder !== null;

/** After the first pages and the copy on the phone, which takes the storage for a moment. */
const startsAfter = 12_000;
/** More letters than this go through memory in parts, as a large backup. */
const mostInOneText = 20_000_000;

let state: FolderBackup = { is: 'off' };
const listeners = new Listeners();
const show = (next: FolderBackup) => {
  state = next;
  listeners.tell();
};

export const useFolderBackup = () => useSyncExternalStore(listeners.add, () => state);

/** The last thing that was asked of the folder. The next one waits for it. */
let queue: Promise<unknown> = Promise.resolve();

/** Looks whether a copy is due, and brings it there. `asked` makes one in any case. */
async function bringCopy(journal: Journal, asked: boolean): Promise<void> {
  if (!backupFolder) return;
  const found = await backupFolder.look();
  if (!found) return show({ is: 'off' });
  const mark = await readMark();
  const last = mark?.at ?? null;
  if (!found.isOpen) return show({ is: 'lost', last });
  const folder = found.name ?? 'your folder';
  const keeper = autoCopies();
  if (!keeper || (!asked && mark && today(new Date(mark.at)) === today())) {
    return show({ is: 'on', folder, last });
  }
  try {
    if (asked) {
      show({ is: 'working', folder, last });
      await keeper.make('asked');
    } else await keeper.makeIfDue();
    const [copy] = await keeper.list();
    // Without a new copy on the phone, nothing changed since the last one that got there.
    if (!copy || (!asked && copy.id === mark?.copyId)) return show({ is: 'on', folder, last });
    show({ is: 'working', folder, last });
    const withPdfs = (await journal.settings.get('backupPdfs')) !== 'off';
    const file = await keeper.send(
      copy,
      (backup) => makeBackupFile(backup, withPdfs),
      pdfsInBackup,
      mostInOneText,
    );
    const at = new Date();
    try {
      const name = nameOfFolderCopy(appInfo.name, at, file.ending);
      // The older ones are only let go once all of the new one is there.
      if ((await backupFolder.put(file.uri, name)) !== file.size) throw new Error('The copy was cut short.');
      const names = (await backupFolder.list()).map((one) => one.name);
      for (const old of folderCopiesToDrop(appInfo.name, names, name)) {
        // One that can't go now goes the next time.
        await backupFolder.remove(old).catch(() => undefined);
      }
    } finally {
      file.drop();
    }
    await writeMark({ copyId: copy.id, at: at.toISOString() });
    show({ is: 'on', folder, last: at.toISOString() });
  } catch {
    show({ is: 'failed', folder, last });
  }
}

/** After whatever is going on already. */
export function backUpToFolder(journal: Journal, { asked = false } = {}): Promise<void> {
  const next = queue.then(() => bringCopy(journal, asked));
  queue = next.catch(() => undefined);
  return next;
}

/** Lets the player pick a folder, and puts the first copy there. The answer is null when there is one. */
export async function pickBackupFolder(journal: Journal): Promise<'cancelled' | 'blocked' | null> {
  if (!backupFolder) return 'blocked';
  const answer = await backupFolder.pick();
  if (answer !== 'picked') return answer;
  await writeMark(null);
  await backUpToFolder(journal, { asked: true });
  return null;
}

/** Lets go of the folder. The copies in it stay. */
export async function stopFolderBackup(): Promise<void> {
  await queue;
  await backupFolder?.forget();
  await writeMark(null);
  show({ is: 'off' });
}

/** Looks a moment after the app opens or comes back. */
export function followFolderBackup(journal: Journal): () => void {
  if (!backupFolder) return () => undefined;
  let timer: ReturnType<typeof setTimeout>;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void backUpToFolder(journal).catch(() => undefined), startsAfter);
  };
  soon();
  const listener = AppState.addEventListener('change', (next) => {
    if (next === 'active') soon();
    else clearTimeout(timer);
  });
  return () => {
    clearTimeout(timer);
    listener.remove();
  };
}
