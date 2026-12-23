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

export async function pickBackupFile(): Promise<string | null> {
  const picked = await getDocumentAsync({ type: '*/*' });
  if (picked.canceled) return null;
  return (await picked.assets[0].file?.text()) ?? null;
}
