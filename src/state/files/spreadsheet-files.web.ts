/** What the browser preview uses in place of spreadsheet-files.ts. The bundler picks it because of `.web` in its name. */

import { getDocumentAsync } from 'expo-document-picker';

/** The browser preview downloads the file instead of sharing it. */
export async function shareSpreadsheet(name: string, bytes: Uint8Array): Promise<void> {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  link.download = `${name}.xlsx`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function pickSpreadsheet(): Promise<Uint8Array | null> {
  const picked = await getDocumentAsync({ type: '*/*' });
  if (picked.canceled) return null;
  const file = picked.assets[0].file;
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
}
