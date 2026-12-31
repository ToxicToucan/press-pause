/** What a PC and the browser preview use in place of spreadsheet-files.ts. The bundler picks it because of `.web` in its name. */

import { getDocumentAsync } from 'expo-document-picker';

import { saveFile } from './save-file';

const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function shareSpreadsheet(name: string, bytes: Uint8Array): Promise<void> {
  await saveFile(`${name}.xlsx`, type, [new Uint8Array(bytes)]);
}

/** Lets the player pick a spreadsheet, and gives back what is in the file. */
export async function pickSpreadsheet(): Promise<Uint8Array | null> {
  const picked = await getDocumentAsync({ type: '*/*' });
  if (picked.canceled) return null;
  const file = picked.assets[0].file;
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
}
