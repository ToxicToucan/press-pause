/** What the last look into a backup file said, for the page that guides a move. Forgotten when the app closes. */

import { useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';

type Checked = {
  /** When that backup was made. */
  madeAt: string;
  /** The journal was the same at that moment. */
  isSame: boolean;
  /** Manuals and guides the journal has a link to, and that the file leaves out. */
  missingPdfs: number;
};

let last: Checked | null = null;
const listeners = new Listeners();

export function noteChecked(checked: Checked): void {
  last = checked;
  listeners.tell();
}

export const useChecked = () => useSyncExternalStore(listeners.add, () => last);
