/** Scrolls a page to something on it. */

import { useEffect, useRef, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import { rectOf } from '@/components/ui/rect';

type Props = {
  /** What is looked for. It can be missing until the page has scrolled close to it. */
  target: RefObject<ViewInstance | null>;
  /** Empty views right above and below the part that scrolls. */
  start: RefObject<ViewInstance | null>;
  end: RefObject<ViewInstance | null>;
  scroller: RefObject<ScrollViewInstance | null>;
  /** How far the page is scrolled now. */
  scrolled: RefObject<number>;
  /** About how far down it is. Null when it isn't on the page. */
  guess: () => number | null;
};

const looksEvery = 80;
const mostLooks = 12;

/**
 * Scrolls to something once, when it first shows. Long lists only draw what is near, so it gets close
 * first, and then looks where the thing really is.
 */
export function IntoSight(props: Props) {
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    let looks = 0;
    const timer = setInterval(() => {
      looks += 1;
      if (looks >= mostLooks) clearInterval(timer);
      const { target, start, end, scroller, scrolled, guess } = latest.current;
      const top = rectOf(start.current)?.y;
      const bottom = rectOf(end.current)?.y;
      if (top === undefined || bottom === undefined) return;
      const found = rectOf(target.current);
      let y: number | null;
      if (found) {
        const spare = Math.max(0, bottom - top - found.height) / 2;
        const off = found.y - top - spare;
        // Anywhere in sight is fine. The end of the page can also keep it from the middle.
        if (Math.abs(off) <= spare) return clearInterval(timer);
        y = scrolled.current + off;
      } else {
        // Once is enough. After that it takes the list a moment to draw what is there.
        y = looks === 1 ? guess() : scrolled.current;
      }
      if (y === null) return clearInterval(timer);
      scroller.current?.scrollTo({ y: Math.max(0, y), animated: false });
    }, looksEvery);
    return () => clearInterval(timer);
  }, []);
  return null;
}
