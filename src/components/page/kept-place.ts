/** Brings a page back to where it was scrolled. */

import { useCallback, useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

/** Remembers how far a page is scrolled. */
export function useKeptPlace() {
  const scroller = useRef<ScrollViewInstance>(null);
  const y = useRef(0);
  const remember = useCallback((next: number) => {
    y.current = next;
  }, []);
  const place = useCallback(() => y.current, []);
  return { scroller, place, remember };
}
