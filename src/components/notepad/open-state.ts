/** Which page and which folders are open in Notepad mode. */

import { router } from 'expo-router';

import type { PageRef } from '@/domain/writing/notepad';

/** What is open in Notepad mode: a page, or a note that is only now being written. */
export type Opened = {
  /** Null for notes without a game. */
  gameId: string | null;
} &
  /** `folder` is the one it was picked in, where the next note goes too. */
  (
    | { page: PageRef; folder?: string }
    /** `start` is what is in it already, such as the name from a link. `key` tells one new note from the next. */
    | { page: null; folder: string; start: string; key: number }
  );

/** The folders that are unfolded: a game's by its id, and those in it by `inGame`. */
export type Unfolded = ReadonlySet<string>;

/** The two that hold no game's folders. Ids of games are never like these. */
export const noGame = 'no-game';
export const archived = 'archived';

/** Notepad mode with the folder of a game open, or with all of them. `box` is a text box from `lendTextBox`. */
export const openNotepad = (game?: string, tab?: string, box?: string) =>
  router.push({ pathname: '/notepad', params: { game, tab, box } });

/** What every folder is given. */
export type TreeControls = {
  opened: Opened | null;
  unfolded: Unfolded;
  onFold: (key: string) => void;
  onOpen: (next: Opened) => void;
  /** Starts a note in that folder. */
  onNew: (gameId: string | null, folder: string) => void;
  /** A note without a game has one now, and is this entry from here on. */
  onFiled: (gameId: string, entryId: string, thoughtId: string) => void;
};
