import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

const kinds = {
  json: { mimeType: 'application/json', UTI: 'public.json' },
  md: { mimeType: 'text/markdown', UTI: 'net.daringfireball.markdown' },
};

/** Opens the share sheet. The player picks where the file goes, and nothing is sent before that. */
export async function shareFile(name: string, kind: keyof typeof kinds, text: string): Promise<void> {
  const file = new File(Paths.cache, `${name}.${kind}`);
  if (file.exists) file.delete();
  await file.write(text);
  try {
    await shareAsync(file.uri, kinds[kind]);
  } finally {
    // The copy in the app's own folder isn't a backup, so don't leave it around.
    if (file.exists) file.delete();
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

export const keepSafetyCopy = async (text: string): Promise<void> => {
  // Written next to the earlier one first, so a full phone can't cost the player both.
  const next = new File(Paths.document, 'before-restore.new.json');
  if (next.exists) next.delete();
  try {
    await next.write(text);
    await next.move(safetyCopy(), { overwrite: true });
  } catch (error) {
    if (next.exists) next.delete();
    throw error;
  }
};

export const readSafetyCopy = async (): Promise<string | null> => {
  const file = safetyCopy();
  return file.exists ? file.text() : null;
};

export const hasSafetyCopy = () => safetyCopy().exists;

export function dropSafetyCopy(): void {
  const file = safetyCopy();
  if (file.exists) file.delete();
}
