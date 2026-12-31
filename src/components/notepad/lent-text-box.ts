/** Lends a text box of the app to Notepad mode and gives it back. */

import type { PageRef } from '@/domain/writing/notepad';
import type { Selection } from '@/domain/writing/markdown-edit';

/**
 * A text box of the app that is being written in Notepad mode. Its form stays open underneath and keeps the
 * words, so nothing is saved twice and nothing is lost.
 */
export type LentBox = {
  gameId: string | null;
  label: string;
  /** The page of Notepad mode with these words, when they are in the journal already. */
  page: PageRef | null;
  isCode: boolean;
  /** Every letter is in the journal at once, without a Save button. */
  savesItself: boolean;
  text: string;
  selection: Selection;
  /** It covered its page, so it does that again after Notepad mode. */
  wasOpen: boolean;
  write: (text: string) => void;
  /** Notepad mode was left. */
  onBack: () => void;
};

const lent = new Map<string, LentBox>();
let count = 0;

export function lendTextBox(box: LentBox): string {
  const id = String(++count);
  lent.set(id, box);
  return id;
}

export const getLentBox = (id: string | undefined): LentBox | null => (id && lent.get(id)) || null;
export const returnTextBox = (id: string) => lent.delete(id);

/** Stands for the folder of a box that isn't in the journal yet. */
export const boxFolder = 'box';
