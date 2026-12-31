/** Lets long titles slide by one after another, never all at once. */

import { isMotionReduced } from './haptics';

/** A text that is cut off and could slide by. */
export type Slider = {
  /** What it says. The same words slide by themselves only once while the app is open. */
  words: string;
  /** Whether all of it is in sight. */
  isInSight: () => Promise<boolean>;
  /** Slides there and back, and says when it is done. */
  slide: () => Promise<void>;
};

/** Long enough for a page to finish opening, or for a list to come to rest. */
const settles = 700;

const waiting = new Set<Slider>();
const seen = new Set<string>();
let moving: Slider | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Lets the next title in sight slide, if none is sliding now. Each does that once, and only one at a time,
 * or the page would never be still.
 */
async function next() {
  if (moving || isMotionReduced()) return;
  for (const slider of [...waiting]) {
    if (seen.has(slider.words)) {
      waiting.delete(slider);
      continue;
    }
    const isInSight = await slider.isInSight();
    // Something may have been touched or taken away meanwhile.
    if (moving) return;
    if (isInSight && waiting.has(slider)) return void run(slider);
  }
}

/** Slides one title, and then looks for the next. */
async function run(slider: Slider) {
  moving = slider;
  seen.add(slider.words);
  waiting.delete(slider);
  await slider.slide();
  // Another one may have been touched since.
  if (moving !== slider) return;
  moving = null;
  showNextSoon();
}

/** Looks for the next one once nothing has changed for a moment. A list that scrolls calls it too. */
export function showNextSoon() {
  clearTimeout(timer);
  if (waiting.size > 0) timer = setTimeout(() => void next(), settles);
}

/** Lines it up behind the others. Returns how to take it out again. */
export function queueTitle(slider: Slider): () => void {
  if (!seen.has(slider.words)) {
    waiting.add(slider);
    showNextSoon();
  }
  return () => {
    waiting.delete(slider);
    if (moving !== slider) return;
    moving = null;
    showNextSoon();
  };
}

/** A finger is on it, so it goes first, also when it went before. */
export function slideNow(slider: Slider) {
  if (moving !== slider && !isMotionReduced()) void run(slider);
}
