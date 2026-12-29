/** Keeps what is being written safe while it is typed. A form uses `useDraft` in place of `useState`. */

import { use, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import type { DraftRepository } from '@/storage/drafts';

import { JournalContext, useJournal } from './journal-context';

type Waiting = { value: unknown } | 'clear';

/** How long to wait before trying again, longer each time. */
const firstWait = 2_000;
const longestWait = 30_000;

/**
 * Writes drafts one after another and remembers what isn't saved yet. It outlives the page that was
 * written on, so text that a full phone refused is still here when that page opens again.
 */
export function createDraftKeeper(drafts: DraftRepository) {
  const waiting = new Map<string, Waiting>();
  const running = new Map<string, Promise<void>>();
  /** Drafts that a save is about to use up. */
  const held = new Set<string>();
  const failed = new Set<string>();
  /** Pages that wait for a draft that couldn't be read. */
  const readers = new Set<() => void>();
  /** Forms on the screen, by the key of their draft. */
  const opened: string[] = [];
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = firstWait;
  let edition = 0;
  let isFailing = false;

  function tell() {
    // Text that couldn't be taken away is no loss, and is tried again without a word.
    isFailing = readers.size > 0 || [...failed].some((key) => waiting.get(key) !== 'clear');
    listeners.forEach((listener) => listener());
  }

  function retry(): Promise<unknown> {
    clearTimeout(timer);
    timer = undefined;
    [...readers].forEach((read) => read());
    return Promise.all([...failed].map(write));
  }

  function tryLater() {
    if (timer) return;
    timer = setTimeout(() => {
      wait = Math.min(wait * 2, longestWait);
      void retry();
    }, wait);
  }

  /** Fast typing skips versions that are already out of date. */
  function write(key: string): Promise<void> {
    const going = running.get(key);
    if (going) return going;
    // Without this the work below would be over before it is noted down, and nothing could follow it.
    if (!waiting.has(key) || held.has(key)) return Promise.resolve();
    /**
     * Writes what waits for this key, and again if more was typed meanwhile. After a failure it
     * tries again later.
     */
    const work = async () => {
      try {
        for (let next = waiting.get(key); next && !held.has(key); next = waiting.get(key)) {
          await (next === 'clear' ? drafts.clear(key) : drafts.set(key, next.value));
          if (waiting.get(key) === next) waiting.delete(key);
        }
        if (failed.delete(key)) tell();
        if (failed.size === 0 && readers.size === 0) wait = firstWait;
      } catch {
        failed.add(key);
        tell();
        tryLater();
      } finally {
        running.delete(key);
      }
    };
    const result = work();
    running.set(key, result);
    return result;
  }

  return {
    /** What was left from last time. A read that fails is tried again, because "nothing" would write over it. */
    async get<T>(key: string, signal: AbortSignal): Promise<T | null> {
      while (true) {
        const mine = waiting.get(key);
        if (mine) return mine === 'clear' ? null : (mine.value as T);
        try {
          return await drafts.get<T>(key);
        } catch {
          await new Promise<void>((resolve) => {
            const again = () => {
              readers.delete(again);
              signal.removeEventListener('abort', again);
              tell();
              resolve();
            };
            readers.add(again);
            signal.addEventListener('abort', again);
            tell();
            tryLater();
          });
          if (signal.aborted) return null;
        }
      }
    },

    keep(key: string, value: unknown): Promise<void> {
      waiting.set(key, { value });
      return held.has(key) ? Promise.resolve() : write(key);
    },

    clear(key: string): Promise<void> {
      waiting.set(key, 'clear');
      return held.has(key) ? Promise.resolve() : write(key);
    },

    /**
     * For a save that takes the draft away in the same transaction. Nothing is written in between, or
     * the old words could come back after the save. If it fails, the words are kept as before.
     */
    async save<T>(key: string, work: () => Promise<T>): Promise<T> {
      await write(key);
      held.add(key);
      try {
        const result = await work();
        waiting.delete(key);
        if (failed.delete(key)) tell();
        return result;
      } finally {
        held.delete(key);
        if (waiting.has(key)) void write(key);
      }
    },

    /** Before the whole journal is replaced. Throws when something typed can't be saved, or it would be lost. */
    async settle(): Promise<void> {
      await Promise.all([...waiting.keys()].map(write));
      if ([...waiting.values()].some((next) => next !== 'clear')) {
        throw new Error('Something you typed is not saved yet.');
      }
    },

    /** After the whole journal was replaced. Pages that are open read their draft again. */
    startOver(): void {
      waiting.clear();
      failed.clear();
      edition++;
      tell();
    },

    /** A form is on the screen. Returns what to call once it is gone. */
    open(key: string): () => void {
      opened.push(key);
      return () => void opened.splice(opened.indexOf(key), 1);
    },
    /** Whether a form about this record is open, with words of its own in it. */
    isOpen: (id: string) => opened.some((key) => key.includes(id)),

    retry,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    edition: () => edition,
    isFailing: () => isFailing,
  };
}

type DraftKeeper = ReturnType<typeof createDraftKeeper>;

const keepers = new WeakMap<DraftRepository, DraftKeeper>();

export function draftKeeperOf(drafts: DraftRepository): DraftKeeper {
  let keeper = keepers.get(drafts);
  if (!keeper) keepers.set(drafts, (keeper = createDraftKeeper(drafts)));
  return keeper;
}

export const useDraftKeeper = (): DraftKeeper => draftKeeperOf(useJournal().drafts);

const never = () => () => undefined;

/** Set while something typed can't be saved, on every page. Null otherwise. */
export function useDraftTrouble(): { retry: () => void } | null {
  // Error pages have no journal.
  const drafts = use(JournalContext)?.drafts;
  const keeper = drafts && draftKeeperOf(drafts);
  const isFailing = useSyncExternalStore(keeper?.subscribe ?? never, () => keeper?.isFailing() ?? false);
  return isFailing && keeper ? { retry: () => void keeper.retry() } : null;
}

/**
 * Keeps half-written text safe while a page is open. `saved` is what was left
 * from last time: undefined while loading, null if there was nothing.
 */
export function useDraft<T>(key: string) {
  const keeper = useDraftKeeper();
  const edition = useSyncExternalStore(keeper.subscribe, keeper.edition);
  const [loaded, setLoaded] = useState<{ key: string; edition: number; draft: T | null }>();

  useEffect(() => keeper.open(key), [keeper, key]);

  useEffect(() => {
    const stop = new AbortController();
    void keeper.get<T>(key, stop.signal).then((draft) => {
      if (!stop.signal.aborted) setLoaded({ key, edition, draft });
    });
    return () => stop.abort();
  }, [keeper, key, edition]);

  const actions = useMemo(
    () => ({
      keep: (value: T) => keeper.keep(key, value),
      clear: () => keeper.clear(key),
      /** Takes the draft away, and gives a way to put it back. Null when nothing was typed. */
      drop: async (): Promise<(() => Promise<void>) | null> => {
        const kept = await keeper.get<T>(key, new AbortController().signal);
        void keeper.clear(key);
        return kept === null || kept === '' ? null : () => keeper.keep(key, kept);
      },
      /** `work` gets the key, and takes the draft away together with what it saves. */
      save: <Result>(work: (key: string) => Promise<Result>) => keeper.save(key, () => work(key)),
    }),
    [keeper, key],
  );
  return { saved: loaded?.key === key && loaded.edition === edition ? loaded.draft : undefined, ...actions };
}
