/** The journal as a ZIP of notes for Obsidian. */

import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import { recordFile, recordOf, type SyncTools } from './folder-sync';
import type { ObsidianExport } from './obsidian';
import { isDrawing } from './pictures-out';

/** Writes the folder as a ZIP, a piece at a time, so the photos never have to fit in memory together. */
export async function zipExport(
  files: ObsidianExport,
  write: (bytes: Uint8Array) => void,
  { digest, findPicture }: SyncTools,
): Promise<void> {
  let failed: Error | null = null;
  const zip = new Zip((error, bytes) => {
    if (error) failed ??= error;
    else write(bytes);
  });
  const add = (path: string, bytes: Uint8Array, pack: boolean) => {
    const name = `${files.folder}/${path}`;
    // JPEGs don't get any smaller.
    const file = pack ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(file);
    file.push(bytes, true);
    if (failed) throw failed;
  };
  for (const { path, text } of files.notes) add(path, strToU8(text), true);
  add(recordFile, strToU8(await recordOf(files, { digest })), true);
  for (const { path, pictureId } of files.pictures) {
    const data = await findPicture(pictureId);
    if (data !== null)
      add(
        path,
        Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)),
        isDrawing(pictureId),
      );
  }
  zip.end();
  if (failed) throw failed;
}
