/** What a PC and the browser preview use in place of obsidian-files.ts. The bundler picks it because of `.web` in its name. */

import { fingerprint } from '@/state/files/fingerprint';
import type { Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';
import { pictureFinder } from '@/storage/pictures-out';

import { saveFile } from './save-file';

/** Saves the whole folder of notes as one ZIP file. */
export async function shareAsZip(journal: Journal, folder: string): Promise<void> {
  const pieces: BlobPart[] = [];
  await zipExport(await obsidianExport(journal, folder), (bytes) => pieces.push(bytes.slice()), {
    digest: fingerprint,
    findPicture: pictureFinder(journal),
  });
  await saveFile(`${folder}.zip`, 'application/zip', pieces);
}
