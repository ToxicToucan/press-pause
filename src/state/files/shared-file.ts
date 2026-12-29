/** Clears away files that were made to share. */

import type { File } from 'expo-file-system';

/**
 * Deletes a file that was made to share. The copy in the app's own folder isn't a backup, so it doesn't stay
 * around. It gets a moment, because the player can pick this app in the share sheet, and that reads the file.
 */
export function dropSoon(file: File): void {
  setTimeout(() => {
    if (file.exists) file.delete();
  }, 15_000);
}
