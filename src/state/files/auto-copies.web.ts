/** What a PC and the browser preview use in place of auto-copies.ts. The bundler picks it because of `.web` in its name. */

import { fingerprint } from '@/state/files/fingerprint';
import { desktop } from '@/config/desktop';
import { createCopyKeeper, type CopyKeeper } from '@/storage/copies';
import { openDesktopFile } from '@/storage/desktop-driver';
import { journalFile } from '@/storage/expo-driver';

let keeper: Promise<CopyKeeper> | null = null;

/**
 * The daily copies on the PC. The rules are the shared ones in `CopyKeeper`, and only how files are reached
 * is different here.
 */
async function makeKeeper(): Promise<CopyKeeper> {
  const { ask } = desktop!;
  // Windows takes forward slashes too.
  const folder = (await ask<string>('journal_folder')).replaceAll('\\', '/');
  return createCopyKeeper(
    {
      journal: `${folder}/${journalFile}`,
      path: (name) => `${folder}/copies/${name}`,
      open: (name) => openDesktopFile(name, true),
      remove: (name) => ask('copy_remove', { name }),
    },
    { now: () => new Date(), digest: fingerprint },
  );
}

/** The copies the app makes by itself, beside the journal. The browser preview keeps no files. */
export function autoCopies(): CopyKeeper | null {
  if (!desktop) return null;
  const found = (keeper ??= makeKeeper().catch((error) => {
    keeper = null;
    throw error;
  }));
  return {
    list: async () => (await found).list(),
    make: async (reason) => (await found).make(reason),
    makeIfDue: async () => (await found).makeIfDue(),
    read: async (copy) => (await found).read(copy),
    send: async (copy, write, pdfs, most) => (await found).send(copy, write, pdfs, most),
    clear: async () => (await found).clear(),
  };
}
