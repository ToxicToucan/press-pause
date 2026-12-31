/** Where the sound of a line lies while it is played. */

import { File, Paths } from 'expo-file-system';

export type LineFile = { uri: string; drop: () => void };

let made = 0;

/**
 * Writes a spoken line to a file, because the player of the phone only plays files. `drop` removes it
 * again.
 */
export async function writeLine(wav: Uint8Array): Promise<LineFile> {
  const file = new File(Paths.cache, `line-${++made}.wav`);
  if (file.exists) file.delete();
  await file.write(wav);
  return {
    uri: file.uri,
    drop: () => {
      try {
        if (file.exists) file.delete();
      } catch {
        // It is in the cache, so iOS clears it.
      }
    },
  };
}
