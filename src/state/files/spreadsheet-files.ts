/** Excel files on the phone: sharing one and picking one. */

import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { dropSoon } from './shared-file';

/** Opens the share sheet for an Excel file. The player picks where it goes. */
export async function shareSpreadsheet(name: string, bytes: Uint8Array): Promise<void> {
  const file = new File(Paths.cache, `${name}.xlsx`);
  if (file.exists) file.delete();
  await file.write(bytes);
  try {
    await shareAsync(file.uri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  } finally {
    dropSoon(file);
  }
}

/** Null when the player closes the picker. */
export async function pickSpreadsheet(): Promise<Uint8Array | null> {
  // Any type, because some cloud drives forget what a file is.
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const file = new File(picked.assets[0].uri);
  try {
    return await file.bytes();
  } finally {
    if (file.exists) file.delete();
  }
}
