/** Backup files on the phone: sharing one, picking one, and the safety copy from before a restore. */

import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { SafetyCopies } from '@/storage/backup';

import { dropSoon } from './shared-file';

const kinds = {
  json: { mimeType: 'application/json', UTI: 'public.json' },
};

/**
 * Opens the share sheet. The player picks where the file goes, and nothing is sent before that. False when
 * no file was made after all. The share sheet doesn't say that, but the window for it on a PC does.
 */
export async function shareFile(name: string, kind: keyof typeof kinds, text: string): Promise<boolean> {
  const file = new File(Paths.cache, `${name}.${kind}`);
  if (file.exists) file.delete();
  await file.write(text);
  try {
    await shareAsync(file.uri, kinds[kind]);
    return true;
  } finally {
    dropSoon(file);
  }
}

/** Opens the share sheet for a PNG, given in base64. */
export async function sharePicture(name: string, data: string): Promise<void> {
  const file = new File(Paths.cache, `${name}.png`);
  if (file.exists) file.delete();
  await file.write(data, { encoding: 'base64' });
  try {
    await shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' });
  } finally {
    if (file.exists) file.delete();
  }
}

/** Null when the player closes the picker. */
export async function pickBackupFile(): Promise<string | null> {
  // Any type, because some cloud drives forget what a file is.
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const file = new File(picked.assets[0].uri);
  try {
    return await file.text();
  } finally {
    if (file.exists) file.delete();
  }
}

/** The journal as it was before the last restore, kept in the app until the player drops it. */
const safetyCopy = () => new File(Paths.document, 'before-restore.json');
/** One that a restore is still making. Each has a name of its own, so none is ever written over. */
const stagedName = /^before-restore\.[\w-]+\.json$/;

export const safetyCopies: SafetyCopies = {
  stage: async (text) => {
    const file = new File(Paths.document, `before-restore.${randomUUID()}.json`);
    try {
      await file.write(text);
      // A full phone can cut a file short without a word.
      const [wrote, meant] = await Promise.all([
        file.digest('SHA-256'),
        digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
      ]);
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
};

export const readSafetyCopy = async (): Promise<string | null> => {
  const file = safetyCopy();
  return file.exists ? file.text() : null;
};

export const hasSafetyCopy = () => safetyCopy().exists;

export async function dropSafetyCopy(): Promise<void> {
  const file = safetyCopy();
  if (file.exists) file.delete();
}
