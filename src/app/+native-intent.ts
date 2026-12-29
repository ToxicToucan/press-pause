/** iOS hands every link and opened file to this first. It says which page opens. */

import { pageForFile } from '@/state/files/opened-files';
import { takeShareLink } from '@/state/files/share-box';

/**
 * Runs before a link opens a page. A file that was sent to the app has an address of its own kind.
 * The Library was a page of its own once, and is on Home now. What another app shared opens by itself
 * once the journal is there, so that link leads nowhere.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (takeShareLink(path)) return initial ? '/' : null;
  return pageForFile(path) ?? path.replace(/^(\w+:\/\/\/?|\/)?library(?=$|[?#])/, '/');
}
