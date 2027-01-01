/** How far back and forward go, in seconds of speech at normal speed, as in apps for audiobooks. */
export const skipChoices = [5, 10, 15, 30] as const;
export const skipSeconds = skipChoices[0];

/** What was picked, as it was saved. */
export const toSkipSeconds = (saved: string | null): number =>
  skipChoices.find((seconds) => String(seconds) === saved) ?? skipSeconds;

/** After a longer pause the sentence starts again, because by then nobody remembers half of it. */
export const longestPause = 3 * 60_000;

/** A moment in what is read: a line, and the seconds into it. */
type Spot = { index: number; seconds: number };

/** The spot `by` seconds further on, or back when it is below 0. Null when that is past the last line. */
export function jump(
  from: Spot,
  by: number,
  lengthOf: (index: number) => number,
  count: number,
): Spot | null {
  let { index } = from;
  let seconds = from.seconds + by;
  while (seconds < 0 && index > 0) seconds += lengthOf(--index);
  while (seconds >= lengthOf(index)) {
    seconds -= lengthOf(index);
    if (++index >= count) return null;
  }
  return { index, seconds: Math.max(0, seconds) };
}

/** Until a voice was heard: about 165 words a minute. */
export const usualLetterSeconds = 1 / 15;

const longestWord = 40;

/** Where to start talking so that the letter at `at` is heard: its word, and never past the last one. */
export function wordStart(text: string, at: number): number {
  let start = 0;
  for (const { index } of text.matchAll(/(?<=\s)\S*[\p{L}\p{N}]/gu)) {
    if (index > at) break;
    start = index;
  }
  // Japanese and Chinese have no spaces to go by, and there every letter is a good start.
  return at - start > longestWord ? Math.min(at, text.length - 1) : start;
}

type Heard = { letter: number; time: number };

/**
 * How long this voice takes for a letter at normal speed, from two moments in the same line. Too short a
 * stretch says little, so then it stays as it was.
 */
export function letterSeconds(before: number, from: Heard, to: Heard, speed: number): number {
  const seconds = ((to.time - from.time) / 1000) * speed;
  const letters = to.letter - from.letter;
  if (seconds < 1.5 || letters < 15) return before;
  // The voice may have been held up, and no voice is this slow or this fast.
  return Math.min(1 / 7, Math.max(1 / 30, seconds / letters));
}
