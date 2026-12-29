/** What a PC and the browser preview use in place of obsidian-files.ts. The bundler picks it because of `.web` in its name. */

import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

import type { Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';
import { pictureFinder } from '@/storage/pictures-out';

import { saveFile } from './save-file';

export async function shareAsZip(journal: Journal, folder: string): Promise<void> {
  const pieces: BlobPart[] = [];
  await zipExport(await obsidianExport(journal, folder), (bytes) => pieces.push(bytes.slice()), {
    digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
    findPicture: pictureFinder(journal),
  });
  await saveFile(`${folder}.zip`, 'application/zip', pieces);
}
