import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

import type { Journal } from '@/storage/journal';
import { obsidianExport } from '@/storage/obsidian';
import { zipExport } from '@/storage/obsidian-zip';

import type { VaultResult } from './obsidian-files';

/** The browser preview only makes the ZIP. */
export const canPickVault = false;

export const saveToVault = async (_journal: Journal, _folder: string): Promise<VaultResult | null> => null;

export async function shareAsZip(journal: Journal, folder: string): Promise<void> {
  const pieces: BlobPart[] = [];
  await zipExport(await obsidianExport(journal, folder), (bytes) => pieces.push(bytes.slice()), {
    digest: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
    findPicture: async (id) => (await journal.games.findPhoto(id))?.data ?? null,
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(pieces, { type: 'application/zip' }));
  link.download = `${folder}.zip`;
  link.click();
  URL.revokeObjectURL(link.href);
}
