/** Shares the ZIP for Obsidian. */

import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';
import { pictureFinder } from '@/storage/pictures-out';

/** Opens the share sheet with the folder as a ZIP. */
export async function shareAsZip(journal: Journal, folder: string): Promise<void> {
  const files = await obsidianExport(journal, folder);
  const file = new File(Paths.cache, `${folder}.zip`);
  file.create({ overwrite: true });
  try {
    const handle = file.open();
    try {
      await zipExport(files, (bytes) => handle.writeBytesSync(bytes), {
        digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
        findPicture: pictureFinder(journal),
      });
    } finally {
      handle.close();
    }
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' });
  } finally {
    if (file.exists) file.delete();
  }
}
