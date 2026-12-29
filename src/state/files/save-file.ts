/** Saves a file the player asked for, on a PC and in the browser preview. A phone has its share sheet instead. */

import { desktop } from '@/config/desktop';

/** A PC asks where the file should go. The browser preview downloads it. */
export async function saveFile(name: string, type: string, parts: BlobPart[]): Promise<boolean> {
  const file = new Blob(parts, { type });
  if (desktop) return desktop.give<boolean>('save_file', name, new Uint8Array(await file.arrayBuffer()));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
  return true;
}
