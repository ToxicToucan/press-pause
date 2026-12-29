/** Deleting forever, with the PDFs that only what was deleted pointed at. */

import type { Journal } from '@/storage/journal';

import { dropPdfs } from './guide-files';

/** `work` erases rows. The files go after it, so a failed one leaves both. */
export async function eraseWithFiles({ links }: Journal, work: () => Promise<void>): Promise<void> {
  const before = await links.pdfs();
  await work();
  const left = new Set(await links.pdfs());
  // A file that can't be deleted now only takes up room.
  await dropPdfs(before.filter((sha256) => !left.has(sha256))).catch(() => undefined);
}
