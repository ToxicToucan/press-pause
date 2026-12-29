/** What the browser preview uses in place of auto-copies.ts. The bundler picks it because of `.web` in its name. */

import type { CopyKeeper } from '@/storage/copies';

/** The browser preview keeps no files. */
export const autoCopies = (): CopyKeeper | null => null;
