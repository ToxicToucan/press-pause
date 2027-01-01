/** Keeps the line that is being said in sight while a page is read aloud. */

import { use, useEffect, useRef, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { scrollToFollow } from '@/domain/basics/boxes';
import { isMotionReduced } from '@/state/haptics';

import { PageScroll } from '@/components/page/page-scroll';
import { rectOf } from '@/components/ui/rect';

/** The controls of Listen stay over the top of a page that scrolls. */
const barHeight = 60;
/** Long enough to see whether a finger moves the page. */
const lookMs = 60;
/** When one does, the page is left alone for now. */
const lookAgainMs = 500;

/** Where the last line of each page was, counted from the top of what is in it. */
const lastLines = new WeakMap<object, { y: number; height: number }>();

/**
 * Scrolls the page to the line that is being said. `line` names it, and is undefined while it is somewhere
 * else. `part` says where it is in `view`, from 0 to 1, for a sentence inside a long text.
 */
export function useFollowLine(
  view: RefObject<ViewInstance | null>,
  line: string | undefined,
  part: { from: number; to: number } = { from: 0, to: 1 },
) {
  const page = use(PageScroll);
  const inset = use(SafeAreaInsetsContext)?.top ?? 0;
  const now = useRef(part);
  useEffect(() => {
    now.current = part;
  });
  useEffect(() => {
    if (line === undefined || !page) return;
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const place = page.place();
      timer = setTimeout(() => {
        // Never pulls the page away from under a finger.
        if (page.place() !== place) timer = setTimeout(look, lookAgainMs);
        else follow(place);
      }, lookMs);
    };
    const follow = (place: number) => {
      const [text, scroller] = [rectOf(view.current), rectOf(page.scroller.current as ViewInstance | null)];
      if (!text || !scroller) return;
      const { from, to } = now.current;
      const spot = { y: text.y + text.height * from, height: text.height * (to - from) };
      const last = lastLines.get(page);
      lastLines.set(page, { ...spot, y: spot.y + place });
      const distance = scrollToFollow(spot, last ? { ...last, y: last.y - place } : null, {
        top: Math.max(scroller.y, inset) + barHeight,
        bottom: scroller.y + scroller.height,
      });
      if (distance !== 0)
        page.scroller.current?.scrollTo({
          y: Math.max(0, place + distance),
          animated: !isMotionReduced(),
        });
    };
    look();
    return () => clearTimeout(timer);
  }, [line, page, inset, view]);
}
