/**
 * What a key does on a PC depends on the page. A page says so with `useShortcut`, and the last one that
 * did wins, such as a window over a page. On a phone nothing asks for it. The keys themselves are in
 * src/domain/app/shortcuts.ts.
 */

import { useEffect, useLayoutEffect, useRef } from 'react';

/** `back` closes what is open first, as the Back button in the strip does. */
type Kind = 'back' | 'save' | 'undo';
type Entry = { kind: Kind; run: () => void };

const entries: Entry[] = [];

/** `run` is null while there is nothing to do. */
export function useShortcut(kind: Kind, run: (() => void) | null): void {
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  const isOn = run !== null;
  useEffect(() => {
    if (!isOn) return;
    const entry: Entry = { kind, run: () => latest.current?.() };
    entries.push(entry);
    return () => void entries.splice(entries.indexOf(entry), 1);
  }, [kind, isOn]);
}

/** False when the page has nothing for it. */
export function runShortcut(kind: Kind): boolean {
  const found = entries.findLast((entry) => entry.kind === kind);
  found?.run();
  return found !== undefined;
}
