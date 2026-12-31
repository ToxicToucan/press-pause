/** Which boxes, shelves and windows are shut. The screen changes at once and the save follows. */

import { useCallback, useSyncExternalStore } from 'react';

import { Listeners } from '@/domain/basics/listeners';
import type { Journal } from '@/storage/journal';

import { useJournal } from './journal-context';

type Names = readonly string[];
type Change = (names: Names) => Names;

type ClosedBoxes = {
  /** `undefined` while loading. */
  read: () => Names | undefined;
  /** Shows at once and then saves. When the save fails it shows what was saved before, and says so. */
  change: (change: Change) => Promise<void>;
  follow: (listener: () => void) => () => void;
};

const boxesOf = new WeakMap<Journal, ClosedBoxes>();

/**
 * Kept beside the journal, because opening something has to be felt under the finger. As with any other
 * save it would wait for the storage, and then for every page to read everything again.
 */
function createClosedBoxes(journal: Journal): ClosedBoxes {
  const listeners = new Listeners();
  let names: Names | undefined;
  let error: unknown;
  let saving = 0;
  /** Goes up with every change, so an older answer never takes its place. */
  let latest = 0;

  const show = (next: Names) => {
    if (names?.join() === next.join()) return;
    names = next;
    listeners.tell();
  };
  const load = async () => {
    const request = ++latest;
    try {
      const saved = await journal.settings.get('closedBoxes');
      if (request === latest) show((saved ?? '').split(',').filter(Boolean));
    } catch (reason) {
      if (request !== latest || names) return;
      error = reason;
      listeners.tell();
    }
  };
  // Such as a backup that was restored. What is being saved is newer than what that would read.
  journal.onChange(() => {
    if (saving === 0) void load();
  });
  void load();

  return {
    read: () => {
      if (error) throw error;
      return names;
    },
    change: async (change) => {
      if (!names) await load();
      const next = change(names ?? []);
      latest++;
      saving++;
      show(next);
      try {
        // No other page has anything to draw again.
        await journal.settings.setQuietly('closedBoxes', next.join());
      } catch (reason) {
        saving--;
        if (saving === 0) await load();
        throw reason;
      }
      saving--;
    },
    follow: listeners.add,
  };
}

/**
 * The one keeper of this journal's shut boxes. There may only be one, or two pages would each believe
 * something else.
 */
function closedBoxesOf(journal: Journal): ClosedBoxes {
  let boxes = boxesOf.get(journal);
  if (!boxes) {
    boxes = createClosedBoxes(journal);
    boxesOf.set(journal, boxes);
  }
  return boxes;
}

/** The boxes that were left closed, such as "game.photos". */
export function useClosedBoxes(): Names | undefined {
  const { follow, read } = closedBoxesOf(useJournal());
  return useSyncExternalStore(follow, read);
}

/** Puts a name in the list of closed boxes, or takes it out. */
export function useSetClosed() {
  const journal = useJournal();
  return useCallback(
    (name: string, isIn: boolean) =>
      closedBoxesOf(journal).change((names) => [
        ...names.filter((other) => other !== name),
        ...(isIn ? [name] : []),
      ]),
    [journal],
  );
}
