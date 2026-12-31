/**
 * How screens read the journal and stay up to date. `useJournalQuery` runs a question, gives its
 * answer to the screen, and runs it again after every save. That one rule is why no screen ever has
 * to be told that something changed.
 */

import { useEffect, useState } from 'react';

import { isSame } from '@/domain/basics/is-same';
import type { Journal } from '@/storage/journal';
import { useJournal } from './journal-context';

type Known = {
  /** The last answers. A save empties it, so what is in it is never out of date. */
  answers: Map<unknown, unknown>;
  /** The same, kept through a save, for how things look. */
  last: Map<unknown, unknown>;
  /** What is being read right now. */
  asked: Map<unknown, Promise<unknown>>;
};
const knownOf = new WeakMap<Journal, Known>();

/**
 * What was already read from this journal. A save makes the answers old, so they are thrown away then.
 * `last` stays, to fill a page while the new answer is on its way.
 */
function knownOfJournal(journal: Journal): Known {
  let known = knownOf.get(journal);
  if (!known) {
    const fresh: Known = { answers: new Map(), last: new Map(), asked: new Map() };
    journal.onChange(() => {
      fresh.answers.clear();
      fresh.asked.clear();
    });
    knownOf.set(journal, fresh);
    known = fresh;
  }
  return known;
}

/**
 * Reads something once for everything on the screen that asks at the same time. Every cover asks for the
 * same few settings, and the storage answers one question after another.
 */
export function ask<T>(journal: Journal, query: (journal: Journal) => Promise<T>, key: unknown): Promise<T> {
  if (key === undefined) return query(journal);
  const { answers, last, asked } = knownOfJournal(journal);
  const already = asked.get(key);
  if (already) return already as Promise<T>;
  const answer: Promise<T> = query(journal).then(
    (value) => {
      // After a save someone else may be asking again already.
      if (asked.get(key) === answer) {
        asked.delete(key);
        answers.set(key, value);
        last.set(key, value);
      }
      return value;
    },
    (error: unknown) => {
      if (asked.get(key) === answer) asked.delete(key);
      throw error;
    },
  );
  asked.set(key, answer);
  return answer;
}

/**
 * Runs a query and runs it again after every save. `undefined` means loading.
 * A failed read is thrown to the nearest error screen. Memoize `query`.
 * With a `key`, the answer is there at once on the next page that asks. Leave the key out when
 * the answer depends on the time, on what is hidden, or on something saved with `quietTransaction`.
 * With `staysShown`, what mounts right after a save starts with the answer from before it.
 */
export function useJournalQuery<T>(
  query: (journal: Journal) => Promise<T>,
  key?: unknown,
  staysShown = false,
): T | undefined {
  const journal = useJournal();
  const [state, setState] = useState<{ query: unknown; value?: T; error?: unknown } | undefined>(() => {
    const { answers, last } = knownOfJournal(journal);
    const known = staysShown ? last : answers;
    return key !== undefined && known.has(key) ? { query, value: known.get(key) as T } : undefined;
  });

  useEffect(() => {
    let latest = 0;
    let stopped = false;
    /**
     * Trip of a note, stop 6 of 7: something was saved, so ask again. When two answers overlap, only the
     * newest one counts.
     */
    const refresh = () => {
      const request = ++latest;
      const isCurrent = () => !stopped && request === latest;
      ask(journal, query, key).then(
        (value) => {
          if (!isCurrent()) return;
          // A save changes little, so most of the page has nothing to draw again.
          setState((before) =>
            before && before.query === query && !before.error && isSame(before.value, value)
              ? before
              : { query, value },
          );
        },
        (error: unknown) => isCurrent() && setState({ query, error }),
      );
    };
    refresh();
    const unsubscribe = journal.onChange(refresh);
    return () => {
      stopped = true;
      unsubscribe();
    };
  }, [journal, query, key]);

  // Ignore a result that belongs to the previous game.
  if (state?.query !== query) return undefined;
  if (state.error) throw state.error;
  return state.value;
}

/** For a query that never changes, which is its own key. */
export const useKept = <T>(query: (journal: Journal) => Promise<T>) => useJournalQuery(query, query);
/** The same for how things look, or a box that gets a new place on its shelf changes its looks for a moment. */
export const useLooksOf = <T>(query: (journal: Journal) => Promise<T>) => useJournalQuery(query, query, true);
