/** What was heard so far. `live` can still change while the player talks. */
export type Heard = { done: string; live: string };

export const nothingHeard: Heard = { done: '', live: '' };

/** The phone hands over finished pieces one by one, with guesses for the next piece in between. */
export function hear({ done }: Heard, words: string, isFinal: boolean): Heard {
  const next = words.trim();
  if (!isFinal) return { done, live: next };
  return { done: [done, next].filter(Boolean).join(' '), live: '' };
}

export const wordsOf = ({ done, live }: Heard) => [done, live].filter(Boolean).join(' ');

/**
 * Puts spoken words where the cursor is, with spaces around them where they are needed.
 * A box with one line holds a name or a few words, so it gets no full stop at the end.
 */
export function placeWords(
  text: string,
  cursor: { start: number; end: number },
  spoken: string,
  oneLine: boolean,
): string {
  let words = spoken.trim();
  if (oneLine) words = words.replace(/\s+/g, ' ').replace(/(?<!\.)\.$/, '');
  if (!words) return text;
  const before = text.slice(0, cursor.start);
  const after = text.slice(cursor.end);
  return [
    before,
    before && !/[\s(“"]$/.test(before) ? ' ' : '',
    words,
    after && !/^[\s.,!?;:)”"]/.test(after) ? ' ' : '',
    after,
  ].join('');
}

/** Apple advises no more than 100. */
const mostHints = 100;
const longestHint = 4;

/** Names worth listening for, most useful first. Whole sentences don't help, so those stay out. */
export function namesToHear(names: string[]): string[] {
  const parts = names.flatMap((name) => name.split(' > ')).map((name) => name.trim());
  return [...new Set(parts)]
    .filter((name) => name && name.split(/\s+/).length <= longestHint)
    .slice(0, mostHints);
}

/** The phone's own language when it can be typed up, or the closest one to it. */
export function pickLanguage(wanted: string, offered: string[]): string {
  const [language] = wanted.split('-');
  return (
    offered.find((one) => one === wanted) ??
    (language === 'en' ? offered.find((one) => one === 'en-US') : undefined) ??
    offered.find((one) => one.split('-')[0] === language) ??
    'en-US'
  );
}
