/**
 * What the app runs inside the website of a guide, to know where the player is and to bring them back.
 * It is plain JavaScript in a string, because it runs on the page and not in the app. Nothing of the page
 * is copied: only a number worked out from the words at the top of the screen goes to the app.
 */

import type { SitePlace } from '@/domain/journal/reading-place';

/** Long pages load in pieces, so the place can take a while to be there. */
export const lookForMs = 15_000;

/** Written as words, because the app's own functions can't be read back as text on an iPhone. */
const onPage = String.raw`(want, most) => {
  const page = window;
  if (page.keepsPlace) return;
  page.keepsPlace = true;
  const tell = (what) => page.ReactNativeWebView?.postMessage(JSON.stringify(what));
  const blocks = 'p,h1,h2,h3,h4,h5,h6,li,pre,td,dt,dd,blockquote,figcaption';
  const share = (value) => Math.min(1, Math.max(0, value || 0));
  /** A number for the words of a block, the same every time. */
  const markOf = (block) => {
    const words = (block.textContent ?? '').slice(0, 400).replace(/\s+/g, ' ').trim();
    if (words.length < 3) return null;
    let mark = 0x811c9dc5;
    for (let at = 0; at < words.length; at++)
      mark = Math.imul(mark ^ words.charCodeAt(at), 0x01000193) >>> 0;
    return mark;
  };
  /** Only the innermost ones, because a table can hold the whole page. */
  const all = () =>
    Array.from(document.querySelectorAll(blocks)).filter((one) => !one.querySelector(blocks));
  /** A bar that stays at the top isn't where the player reads. */
  const isStuck = (block) => {
    for (let one = block; one; one = one.parentElement) {
      if (/fixed|sticky/.test(getComputedStyle(one).position)) return true;
    }
    return false;
  };
  const whole = () => document.scrollingElement ?? document.documentElement;
  /** Some sites scroll a part of the page and not the page. */
  let part = null;
  const scroller = () => (part && part.isConnected ? part : whole());
  const here = () => {
    const box = scroller();
    const down = share(box.scrollTop / (box.scrollHeight - box.clientHeight));
    const place = { mark: null, nth: 0, within: 0 };
    const every = all();
    for (const block of every) {
      const { bottom, top, height } = block.getBoundingClientRect();
      if (height < 1 || bottom <= 4 || isStuck(block)) continue;
      const mark = markOf(block);
      if (mark === null) continue;
      place.mark = mark;
      for (const before of every) {
        if (before === block) break;
        if (markOf(before) === mark) place.nth++;
      }
      place.within = share(-top / height);
      break;
    }
    return { in: 'site', url: location.href, share: down, ...place };
  };
  /** Goes to the place. False when it isn't on the page yet. */
  const go = (place) => {
    let left = place.nth;
    const block = all().find((one) => markOf(one) === place.mark && left-- === 0);
    if (!block) return false;
    block.scrollIntoView({ block: 'start', behavior: 'instant' });
    let box = block.parentElement;
    while (
      box &&
      !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))
    ) {
      box = box.parentElement;
    }
    (box ?? whole()).scrollTop += place.within * block.getBoundingClientRect().height;
    return true;
  };
  /** The part that scrolls, also before the player touched it. */
  const moving = () => {
    const all = whole();
    if (part || all.scrollHeight > all.clientHeight + 4) return scroller();
    part =
      Array.from(document.querySelectorAll('body *')).find(
        (one) =>
          one.clientHeight > innerHeight * 0.6 &&
          one.scrollHeight > one.clientHeight + 4 &&
          /auto|scroll/.test(getComputedStyle(one).overflowY),
      ) ?? null;
    return scroller();
  };
  // For the arrows and the size of the words in Focus Mode.
  page.guideTurns = (by) => {
    stop(false);
    moving().scrollBy({ top: innerHeight * by, behavior: 'smooth' });
  };
  page.guideSizes = (percent) => {
    const place = here();
    for (const one of [document.documentElement, document.body])
      one?.style.setProperty('-webkit-text-size-adjust', percent + '%', 'important');
    // Larger words push everything down, so it goes back to the same ones.
    if (place.mark !== null && !isLooking) requestAnimationFrame(() => go(place));
  };
  let isLooking = Boolean(
    want && want.url.split('#')[0] === location.href.split('#')[0] && want.share > 0,
  );
  const stop = (isFound) => {
    if (!isLooking) return;
    isLooking = false;
    tell({ found: isFound });
  };
  if (isLooking && want) {
    const began = Date.now();
    let foundAt = 0;
    tell({ looks: true });
    const look = () => {
      if (!isLooking) return;
      const time = Date.now();
      if (want.mark !== null && go(want)) foundAt = foundAt || time;
      // Pictures and ads above it still come in and push it down, so it is held a moment.
      if (foundAt ? time - foundAt > 2500 : time - began > most) {
        if (!foundAt) {
          const box = scroller();
          box.scrollTop = want.share * (box.scrollHeight - box.clientHeight);
        }
        return stop(foundAt > 0);
      }
      // The end of what is there is what makes a site load more.
      if (!foundAt && time - began > 1200) whole().scrollTop = whole().scrollHeight;
      setTimeout(look, foundAt ? 500 : 350);
    };
    look();
  }
  // The player moves it now, so the app lets go.
  for (const touch of ['touchstart', 'wheel', 'keydown', 'mousedown']) {
    addEventListener(touch, () => stop(false), { passive: true, capture: true });
  }
  let waits;
  const report = () => {
    waits = undefined;
    if (!isLooking) tell(here());
  };
  // Being here at all says that this is the guide in use.
  setTimeout(report, 1500);
  addEventListener(
    'scroll',
    ({ target }) => {
      if (target instanceof Element && target.clientHeight > innerHeight * 0.6) part = target;
      waits ??= setTimeout(report, 700);
    },
    { passive: true, capture: true },
  );
}`;

/** The script for a page. With a place it goes there first. `true` is what iOS wants at the end. */
export const siteScript = (want: SitePlace | null, most = lookForMs): string =>
  `(${onPage})(${JSON.stringify(want).replace(/</g, '\\u003c')},${most});true;`;

/** How much of a screen an arrow moves. The last lines stay in view at the other end. */
export const turnShare = 0.85;

/** Moves the page almost a screen further, or back. */
export const turnScript = (isDown: boolean): string =>
  `window.guideTurns?.(${isDown ? turnShare : -turnShare});true;`;

/** How large the words of a website can be, in percent. */
export const wordSizes = [100, 115, 130, 160, 200] as const;

export const sizeScript = (percent: number): string => `window.guideSizes?.(${percent});true;`;
