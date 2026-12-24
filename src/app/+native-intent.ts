import { pageForFile } from '@/state/opened-files';

/**
 * Runs before a link opens a page. A file that was sent to the app has an address of its own kind.
 * The Library was a page of its own once, and is on Home now.
 */
export const redirectSystemPath = ({ path }: { path: string }): string =>
  pageForFile(path) ?? path.replace(/^(\w+:\/\/\/?|\/)?library(?=$|[?#])/, '/');
