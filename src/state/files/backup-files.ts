/** Backup files on the phone: sharing one, picking one, and the safety copy from before a restore. */

import { randomUUID } from 'expo-crypto';
import { getDocumentAsync } from 'expo-document-picker';
import { File, FileMode, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { ValidationError } from '@/domain/basics/errors';
import { fingerprint } from '@/state/files/fingerprint';
import type { BackupRepository, BackupSource, SafetyCopies } from '@/storage/backup';
import { openFile } from '@/storage/expo-driver';
import { startsLikeLarge, type LargeFile } from '@/storage/large-backup';

import { dropSoon, placeToShare } from './shared-file';

const kinds = {
  json: { mimeType: 'application/json', UTI: 'public.json' },
  /** A large backup. iOS knows it from `UTExportedTypeDeclarations` in app.json. */
  journalbackup: { mimeType: 'application/octet-stream', UTI: 'com.toxictoucan.gamejournal.backup' },
};

/**
 * Opens the share sheet. The player picks where the file goes, and nothing is sent before that. False when
 * no file was made after all. The share sheet doesn't say that, but the window for it on a PC does.
 */
export async function shareFile(name: string, kind: 'json', text: string): Promise<boolean> {
  const file = placeToShare(`${name}.${kind}`);
  await file.write(text);
  try {
    await shareAsync(file.uri, kinds[kind]);
    return true;
  } finally {
    dropSoon(file);
  }
}

/**
 * SQLite wants a folder and a name, and the files have addresses. It would make an empty file where one was
 * deleted meanwhile, so only a new one may be missing.
 */
const largeAt = (file: File, isNew = false): LargeFile => ({
  open: async () => {
    if (!isNew && !file.exists) throw new ValidationError(`That backup isn't on this phone any more.`);
    const path = decodeURIComponent(file.uri.replace(/^file:\/\//, ''));
    const end = path.lastIndexOf('/');
    return openFile(path.slice(end + 1), path.slice(0, end));
  },
});

/** The same for a large backup, which `write` puts in the file. Null on a device that can't. */
export const shareLarge:
  ((name: string, write: (file: LargeFile) => Promise<void>) => Promise<boolean>) | null = async (
  name,
  write,
) => {
  const file = placeToShare(`${name}.journalbackup`);
  try {
    await write(largeAt(file, true));
    await shareAsync(file.uri, kinds.journalbackup);
    return true;
  } finally {
    dropSoon(file);
  }
};

/** Makes a file of a backup without asking where it goes. `drop` clears it away once it was copied. */
export async function makeBackupFile(
  backup: BackupRepository,
  withPdfs: boolean,
): Promise<{ uri: string; size: number; ending: keyof typeof kinds; drop: () => void }> {
  const hasPdfs = withPdfs && ((await backup.pdfRoom())?.count ?? 0) > 0;
  const ending = hasPdfs || (await backup.isLarge()) ? 'journalbackup' : 'json';
  const file = placeToShare(`by-itself.${ending}`);
  const drop = () => {
    if (file.exists) file.delete();
  };
  try {
    if (ending === 'json') await file.write(await backup.create());
    else await backup.createLarge(largeAt(file, true), { withPdfs: hasPdfs });
    return { uri: file.uri, size: file.size ?? 0, ending, drop };
  } catch (error) {
    drop();
    throw error;
  }
}

/** A large backup that was opened. It stays while the player looks at it, and there is only one. */
const openedLarge = () => new File(Paths.cache, 'opened.journalbackup');

/** Lets go of that one. Fine when there is none. */
export function dropOpened(): void {
  const file = openedLarge();
  if (file.exists) file.delete();
}

/** Looks at how the file begins, because its name can be anything by now. */
async function isLarge(file: File): Promise<boolean> {
  const handle = file.open(FileMode.ReadOnly);
  try {
    return startsLikeLarge(await handle.readBytes(16));
  } finally {
    handle.close();
  }
}

/** What is in the file, whichever kind of backup it is. The file itself can go after this. */
export async function readBackup(file: File): Promise<BackupSource> {
  if (!(await isLarge(file))) return file.text();
  dropOpened();
  await file.copy(openedLarge());
  return largeAt(openedLarge());
}

/** Opens the share sheet for a PNG, given in base64. */
export async function sharePicture(name: string, data: string): Promise<void> {
  const file = placeToShare(`${name}.png`);
  await file.write(data, { encoding: 'base64' });
  try {
    await shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' });
  } finally {
    dropSoon(file);
  }
}

/** Null when the player closes the picker. */
export async function pickBackupFile(): Promise<BackupSource | null> {
  // Any type, because some cloud drives forget what a file is.
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const file = new File(picked.assets[0].uri);
  try {
    return await readBackup(file);
  } finally {
    if (file.exists) file.delete();
  }
}

/**
 * The journal as it was before the last restore, kept in the app until the player drops it. A large one has
 * the same name, so that there is never a question which of two is the newer.
 */
const safetyCopy = () => new File(Paths.document, 'before-restore.json');
/** One that a restore is still making. Each has a name of its own, so none is ever written over. */
const stagedName = /^before-restore\.[\w-]+\.json$/;

export const safetyCopies: SafetyCopies = {
  stage: async (text) => {
    const file = new File(Paths.document, `before-restore.${randomUUID()}.json`);
    try {
      await file.write(text);
      // A full phone can cut a file short without a word.
      const [wrote, meant] = await Promise.all([file.digest('SHA-256'), fingerprint(text)]);
      if (wrote.toLowerCase() !== meant.toLowerCase()) throw new Error('The copy was cut short.');
    } catch (error) {
      if (file.exists) file.delete();
      throw error;
    }
    return file.name;
  },
  staged: () => Paths.document.list().flatMap(({ name }) => (stagedName.test(name) ? [name] : [])),
  // iOS takes the earlier one away first. If the app stops in between, the staged one is still there.
  promote: async (name) => {
    await new File(Paths.document, name).move(safetyCopy(), { overwrite: true });
  },
  drop: (name) => {
    const file = new File(Paths.document, name);
    if (file.exists) file.delete();
  },
  large: {
    stage: async (write) => {
      const file = new File(Paths.document, `before-restore.${randomUUID()}.json`);
      try {
        // SQLite says so when the phone is full, and has it on the disk before it is done.
        await write(largeAt(file, true));
      } catch (error) {
        if (file.exists) file.delete();
        throw error;
      }
      return file.name;
    },
    read: (name) => ({
      open: async () => {
        const staged = new File(Paths.document, name);
        return largeAt(staged.exists ? staged : safetyCopy()).open();
      },
    }),
  },
};

export const readSafetyCopy = async (): Promise<BackupSource | null> => {
  const file = safetyCopy();
  if (!file.exists) return null;
  // It stays where it is, so it needs no copy.
  return (await isLarge(file)) ? largeAt(file) : file.text();
};

export const hasSafetyCopy = () => safetyCopy().exists;

export async function dropSafetyCopy(): Promise<void> {
  const file = safetyCopy();
  if (file.exists) file.delete();
}
