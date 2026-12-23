import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';

/** Boxes read their contents again when they come back, and that takes a moment. */
const settleMs = 1000;

/**
 * Remembers how far a page was scrolled while one of its boxes takes its place.
 * What comes back is short at first, so it scrolls again as the page grows,
 * until the time is up or a finger takes over.
 */
export function useKeptPlace(isAway: boolean) {
  const scroller = useRef<ScrollViewInstance>(null);
  const y = useRef(0);
  const settling = useRef(false);
  useEffect(() => {
    if (!isAway) return;
    return () => {
      settling.current = true;
      setTimeout(() => (settling.current = false), settleMs);
    };
  }, [isAway]);
  const [handlers] = useState(() => ({
    onContentSizeChange: () => {
      if (settling.current) scroller.current?.scrollTo({ y: y.current, animated: false });
    },
    onScrollBeginDrag: () => {
      settling.current = false;
    },
  }));
  const remember = useCallback((next: number) => {
    if (!settling.current) y.current = next;
  }, []);
  const place = useCallback(() => y.current, []);
  return { scroller, place, remember, handlers };
}
