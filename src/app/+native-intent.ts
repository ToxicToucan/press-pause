import { pageForFile } from '@/state/opened-files';

/** Runs before a link opens a page. A file that was sent to the app has an address of its own kind. */
export const redirectSystemPath = ({ path }: { path: string }): string => pageForFile(path) ?? path;
