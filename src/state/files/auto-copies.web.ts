import type { CopyKeeper } from '@/storage/copies';

/** The browser preview keeps no files. */
export const autoCopies = (): CopyKeeper | null => null;
