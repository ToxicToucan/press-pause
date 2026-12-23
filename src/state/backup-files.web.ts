import { getDocumentAsync } from 'expo-document-picker';

/** The browser preview downloads the file instead of sharing it. */
export async function shareFile(name: string, kind: 'json' | 'md', text: string): Promise<void> {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([text], { type: kind === 'json' ? 'application/json' : 'text/markdown' }),
  );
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

export const keepSafetyCopy = async (text: string): Promise<void> => {
  safetyCopy = text;
};

export const readSafetyCopy = async (): Promise<string | null> => safetyCopy;

export const hasSafetyCopy = () => safetyCopy !== null;

export function dropSafetyCopy(): void {
  safetyCopy = null;
}
