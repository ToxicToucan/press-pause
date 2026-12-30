/** What the browser and the Windows app use in place of line-files.ts. The sound stays in memory. */

import type { LineFile } from './line-files';

export async function writeLine(wav: Uint8Array): Promise<LineFile> {
  const uri = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
  return { uri, drop: () => URL.revokeObjectURL(uri) };
}
