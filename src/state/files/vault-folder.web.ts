/** What a PC and the browser preview use in place of vault-folder.ts. The bundler picks it because of `.web` in its name. */

import { desktop } from '@/config/desktop';
import type { VaultFile } from '@/storage/vault';

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));

/**
 * The Obsidian vault on the PC. Every line hands the question to the program around the page, which is the
 * only one that may touch files.
 */
const connect = ({ ask, give }: NonNullable<typeof desktop>) => ({
  pick: () => ask<'picked' | 'cancelled' | 'blocked'>('vault_pick'),
  open: (name: string, recordFile: string) =>
    ask<{ isOpen: boolean; name?: string; isVault?: boolean } | null>('vault_open', { name, recordFile }),
  forget: () => ask<void>('vault_forget'),
  list: () => ask<{ files: VaultFile[]; waiting: string[] }>('vault_list'),
  read: (path: string) => ask<string | null>('vault_read', { path }),
  size: (path: string) => ask<number | null>('vault_size', { path }),
  write: (path: string, text: string) => give<void>('vault_write', path, new TextEncoder().encode(text)),
  writePicture: (path: string, base64: string) => give<void>('vault_write', path, bytesOf(base64)),
  remove: (path: string) => ask<void>('vault_remove', { path }),
  // Only the iPhone stops an app that is out of sight.
  holdOn: () => Promise.resolve(),
  isDone: () => Promise.resolve(),
});

/** The player's folder on this PC, from `desktop/app/src/vault.rs`. The browser preview has none. */
export const vaultFolder = desktop ? connect(desktop) : null;
