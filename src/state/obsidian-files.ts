import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { recordFile, syncFolder, type Disk, type SyncResult, type SyncTools } from '@/storage/folder-sync';
import type { Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';

export const canPickVault = true;

const toolsFor = (journal: Journal): SyncTools => ({
  digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
  findPicture: async (id) => (await journal.games.findPhoto(id))?.data ?? null,
});

function diskAt(root: Directory): Disk {
  const at = (path: string) => new File(root, ...path.split('/'));
  const ready = (path: string) => {
    const file = at(path);
    file.parentDirectory.create({ intermediates: true, idempotent: true });
    return file;
  };
  return {
    read: async (path) => (at(path).exists ? at(path).text() : null),
    size: async (path) => (at(path).exists ? at(path).size : null),
    write: async (path, text) => {
      await ready(path).write(text);
    },
    writePicture: async (path, base64) => {
      await ready(path).write(base64, { encoding: 'base64' });
    },
    remove: async (path) => {
      at(path).delete();
      const folders = path.split('/').slice(0, -1);
      for (; folders.length > 0; folders.pop()) {
        const folder = new Directory(root, ...folders);
        if (!folder.exists || folder.list().length > 0) return;
        folder.delete();
      }
    },
  };
}

export type VaultResult = SyncResult & {
  games: number;
  /** The folder the player picked. */
  vault: string;
  /** False when nothing says that Obsidian uses that folder. */
  isVault: boolean;
};

/**
 * Asks for the vault and puts the folder in it. Null when the player closes the picker.
 * iOS gives access to that one folder until the app closes, so it asks every time.
 */
export async function saveToVault(journal: Journal, folder: string): Promise<VaultResult | null> {
  let picked: Directory;
  try {
    picked = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String(error))) return null;
    throw error;
  }
  // Picking the folder from last time means the same as picking the vault around it.
  const isOurs = new File(picked, recordFile).exists;
  const root = isOurs ? picked : new Directory(picked, folder);
  const files = await obsidianExport(journal, folder);
  root.create({ intermediates: true, idempotent: true });
  const result = await syncFolder(files, diskAt(root), toolsFor(journal));
  return {
    ...result,
    games: files.games,
    vault: picked.name,
    isVault: isOurs || new Directory(picked, '.obsidian').exists,
  };
}

/** Opens the share sheet with the folder as a ZIP. */
export async function shareAsZip(journal: Journal, folder: string): Promise<void> {
  const files = await obsidianExport(journal, folder);
  const file = new File(Paths.cache, `${folder}.zip`);
  file.create({ overwrite: true });
  try {
    const handle = file.open();
    try {
      await zipExport(files, (bytes) => handle.writeBytesSync(bytes), toolsFor(journal));
    } finally {
      handle.close();
    }
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' });
  } finally {
    if (file.exists) file.delete();
  }
}
