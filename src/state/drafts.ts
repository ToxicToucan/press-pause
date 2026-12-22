import { useEffect, useRef, useState } from 'react';

import { useJournal } from './journal-provider';

/**
 * Keeps half-written text safe while a page is open. `saved` is what was left
 * from last time: undefined while loading, null if there was nothing.
 */
export function useDraft<T>(key: string) {
  const { drafts } = useJournal();
  const [loaded, setLoaded] = useState<{ key: string; draft: T | null }>();
  const waiting = useRef<{ value: T } | null>(null);
  const writing = useRef(false);

  useEffect(() => {
    let stopped = false;
    drafts
      .get<T>(key)
      .catch(() => null)
      .then((draft) => {
        if (!stopped) setLoaded({ key, draft });
      });
    return () => {
      stopped = true;
    };
  }, [drafts, key]);

  /** Fast typing skips versions that are already out of date. */
  async function keep(value: T) {
    waiting.current = { value };
    if (writing.current) return;
    writing.current = true;
    try {
      while (waiting.current) {
        const next = waiting.current.value;
        waiting.current = null;
        await drafts.set(key, next);
      }
    } catch {
      // The text is still on screen, and the next letter tries again.
    } finally {
      writing.current = false;
    }
  }

  async function clear() {
    waiting.current = null;
    await drafts.clear(key).catch(() => undefined);
  }

  return { saved: loaded?.key === key ? loaded.draft : undefined, keep, clear };
}
