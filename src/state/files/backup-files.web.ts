/** What a PC and the browser preview use in place of backup-files.ts. The bundler picks it because of `.web` in its name. */

import { randomUUID } from 'expo-crypto';
import { getDocumentAsync } from 'expo-document-picker';

import { desktop } from '@/config/desktop';
import { ValidationError } from '@/domain/basics/errors';
import type { BackupSource, SafetyCopies } from '@/storage/backup';
import { startsLikeLarge, type LargeFile } from '@/storage/large-backup';

import { saveFile } from './save-file';

/** False when the player closed the window that asks where it should go. */
export const shareFile = (name: string, kind: 'json', text: string): Promise<boolean> =>
  saveFile(`${name}.${kind}`, 'application/json', [text]);

export async function sharePicture(name: string, data: string): Promise<void> {
  const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
  await saveFile(`${name}.png`, 'image/png', [bytes]);
}

/** Only a phone makes and opens large backups for now. */
export const shareLarge:
  ((name: string, write: (file: LargeFile) => Promise<void>) => Promise<boolean>) | null = null;
export const dropOpened = (): void => undefined;
/** Nothing saves itself to a folder here, so nothing asks for this. */
export const makeBackupFile = async (): Promise<never> => {
  throw new Error('Only a phone makes these.');
};

/** What is in the file. */
export async function readBackup(file: Blob): Promise<BackupSource> {
  if (startsLikeLarge(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) {
    throw new ValidationError('This is a large backup, and only the app on a phone can open those.');
  }
  return file.text();
}

export async function pickBackupFile(): Promise<BackupSource | null> {
  const picked = await getDocumentAsync({ type: '*/*' });
  const file = picked.canceled ? null : picked.assets[0].file;
  return file ? readBackup(file) : null;
}

/** The names on a PC. They are checked in `desktop/app/src/files.rs`, which also reads the copy back. */
const keptName = 'before-restore.json';

/** Where the copies are. The browser preview only remembers them while the page is open. */
type Place = {
  stage: (name: string, text: string) => Promise<void>;
  list: () => Promise<string[]>;
  promote: (name: string) => Promise<void>;
  drop: (name: string) => Promise<void>;
  read: () => Promise<string>;
};

/** The safety copy on the PC, kept as a file by the program around the page. */
const onThisPc = ({ ask, give }: NonNullable<typeof desktop>): Place => ({
  stage: (name, text) => give('safety_stage', name, new TextEncoder().encode(text)),
  list: () => ask('safety_list'),
  promote: (name) => ask('safety_promote', { name }),
  drop: (name) => ask('safety_drop', { name }),
  read: async () => new TextDecoder().decode(await ask<ArrayBuffer>('safety_read')),
});

/**
 * The safety copy in a browser. A page can't write files by itself, so it only lasts until the page is
 * closed.
 */
function inThisPage(): Place {
  const files = new Map<string, string>();
  return {
    stage: async (name, text) => void files.set(name, text),
    list: async () => [...files.keys()],
    promote: async (name) => {
      files.set(keptName, files.get(name) ?? '');
      files.delete(name);
    },
    drop: async (name) => void files.delete(name),
    read: async () => files.get(keptName) ?? '',
  };
}

const place = desktop ? onThisPc(desktop) : inThisPage();
/** Known once the app has started, because that always asks for what is staged. */
let isKept = false;

export const safetyCopies: SafetyCopies = {
  stage: async (text) => {
    const name = `before-restore.${randomUUID()}.json`;
    await place.stage(name, text);
    return name;
  },
  staged: async () => {
    const names = await place.list();
    isKept = names.includes(keptName);
    return names.filter((name) => name !== keptName);
  },
  promote: async (name) => {
    await place.promote(name);
    isKept = true;
  },
  drop: place.drop,
};

export const hasSafetyCopy = () => isKept;

export const readSafetyCopy = async (): Promise<string | null> => (isKept ? place.read() : null);

export async function dropSafetyCopy(): Promise<void> {
  await place.drop(keptName);
  isKept = false;
}
