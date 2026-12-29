/** What the browser preview uses in place of backup-files.ts. The bundler picks it because of `.web` in its name. */

import { getDocumentAsync } from 'expo-document-picker';

import type { SafetyCopies } from '@/storage/backup';

/** The browser preview downloads the file instead of sharing it. */
export async function shareFile(name: string, kind: 'json', text: string): Promise<void> {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `${name}.${kind}`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function sharePicture(name: string, data: string): Promise<void> {
  const link = document.createElement('a');
  link.href = `data:image/png;base64,${data}`;
  link.download = `${name}.png`;
  link.click();
}

export async function pickBackupFile(): Promise<string | null> {
  const picked = await getDocumentAsync({ type: '*/*' });
  if (picked.canceled) return null;
  return (await picked.assets[0].file?.text()) ?? null;
}

/** The browser preview only remembers it while the page is open. */
let safetyCopy: string | null = null;

let staged: string | null = null;

export const safetyCopies: SafetyCopies = {
  stage: async (text) => {
    staged = text;
    return 'staged';
  },
  staged: () => (staged === null ? [] : ['staged']),
  promote: async () => {
    [safetyCopy, staged] = [staged, null];
  },
  drop: () => {
    staged = null;
  },
};

export const readSafetyCopy = async (): Promise<string | null> => safetyCopy;

export const hasSafetyCopy = () => safetyCopy !== null;

export function dropSafetyCopy(): void {
  safetyCopy = null;
}
