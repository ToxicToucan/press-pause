/** The words of the open page, saved with every letter. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { noteLetter, useArrivals } from '@/state/pages-being-written';

/** Where the words of a page go. */
export type Store = {
  /** The page that Obsidian can change as well, such as `entry/<id>`. */
  page?: string;
  /** Every letter. No screen hears of it. */
  write: (text: string) => Promise<unknown>;
  /** After a while without a letter, and at the end. Only then `before` is what the page said until now. */
  settle: (text: string, before: string | null) => Promise<unknown>;
  /**
   * For a page that can't be empty: the app is left while it is, maybe only for a moment. Keeps the words
   * from `before` safe, and the page stays open to be written on.
   */
  waitEmpty?: (before: string) => Promise<unknown>;
};

/** How long the player pauses before the rest of the app hears of it. */
const pause = 800;

/**
 * The words of a page that saves by itself. `saved` is what the journal has. What was typed counts from the
 * first letter on, until the journal says something newer.
 */
export function usePageText(saved: string, store: Store, startsWriting: boolean) {
  const [written, setWritten] = useState<string | null>(null);
  const [seen, setSeen] = useState(saved);
  const [isWriting, setIsWriting] = useState(startsWriting);
  const [state, setState] = useState<'saved' | 'failed' | null>(null);
  if (seen !== saved) {
    setSeen(saved);
    // Changed in a form over this page, or just settled.
    if (!isWriting) setWritten(null);
  }
  // Written in Obsidian or on another device meanwhile. The box has the older words, and the next letter would bring them back.
  const arrivals = useArrivals(store.page);
  const [known, setKnown] = useState(arrivals);
  if (known !== arrivals) {
    setKnown(arrivals);
    setWritten(null);
    setIsWriting(false);
  }
  const text = written ?? saved;

  const latest = useRef({ text, store });
  useEffect(() => {
    latest.current = { text, store };
  });
  /** Set from the first letter until everything about it is saved. */
  const work = useRef<{ before: string; timer?: ReturnType<typeof setTimeout>; failed: boolean } | null>(
    null,
  );
  /** The newest writing is the one that counts, whichever answer comes last. */
  const turn = useRef(0);

  const write = useCallback((next: string) => {
    const { store: to, text: before } = latest.current;
    if (next === before) return;
    noteLetter();
    latest.current.text = next;
    setWritten(next);
    const mine = ++turn.current;
    const now = (work.current ??= { before, failed: false });
    clearTimeout(now.timer);
    const tell = (failed: boolean) => {
      if (mine !== turn.current) return;
      now.failed = failed;
      setState(failed ? 'failed' : 'saved');
    };
    to.write(next).then(
      () => tell(false),
      () => tell(true),
    );
    now.timer = setTimeout(() => void to.settle(next, null).catch(() => undefined), pause);
  }, []);

  /**
   * Everything that waits for the end of the writing. Nothing when nothing was written, unless `isNew`:
   * a page that began with a name is kept when the player puts the keys away.
   */
  const finish = useCallback(async (isNew = false) => {
    const { store: to, text: last } = latest.current;
    const done = work.current ?? (isNew ? { before: '', failed: false } : null);
    work.current = null;
    if (!done) return;
    clearTimeout(done.timer);
    try {
      if (done.failed) await to.write(last);
      await to.settle(last, done.before);
    } catch {
      work.current ??= { ...done, failed: true };
      setState('failed');
    }
  }, []);

  useEffect(() => {
    // The widget and the backup read the journal while the app is away.
    const away = AppState.addEventListener('change', (next) => {
      if (next !== 'background') return;
      const { store: to, text: last } = latest.current;
      if (!work.current || !to.waitEmpty || last.trim()) return void finish();
      clearTimeout(work.current.timer);
      to.waitEmpty(work.current.before).catch(() => undefined);
    });
    return () => {
      away.remove();
      void finish();
    };
  }, [finish]);

  return { text, state, isWriting, setIsWriting, write, finish };
}
