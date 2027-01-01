/** Makes room for files that are shared, and clears them away afterwards. */

import { File, Paths } from 'expo-file-system';

/** Files that go in a moment, by their address. */
const leaving = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * An empty place for a file to share. One with the same name may still be on its way out, and would take
 * this one along while the share sheet is open.
 */
export function placeToShare(name: string): File {
  const file = new File(Paths.cache, name);
  clearTimeout(leaving.get(file.uri));
  leaving.delete(file.uri);
  if (file.exists) file.delete();
  return file;
}

/**
 * Deletes a file that was made to share. The copy in the app's own folder isn't a backup, so it doesn't stay
 * around. It gets a moment, because the player can pick this app in the share sheet, and that reads the file.
 */
export function dropSoon(file: File): void {
  const { uri } = file;
  clearTimeout(leaving.get(uri));
  const timer = setTimeout(() => {
    leaving.delete(uri);
    if (file.exists) file.delete();
  }, 15_000);
  leaving.set(uri, timer);
}
