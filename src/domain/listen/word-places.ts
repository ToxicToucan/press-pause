/** Finds the words that are said among the letters on the page, so the right ones light up. */

/** From one letter to another. */
export type Stretch = { from: number; to: number };

/** A word without its signs, because "**Nyx**," on the page is said as "Nyx,". */
const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** A few words can be on the page and not be said, or the other way around, such as an address. */
const lookAhead = 4;

/**
 * Where each said word is in `text`. `shown` are the stretches of it that are drawn, without the signs of
 * Markdown. Null for a word that isn't on the page, such as "done" for a ticked box.
 */
export function wordPlaces(text: string, shown: Stretch[], said: string): (Stretch | null)[] {
  const words: { word: string; from: number; to: number }[] = [];
  let isNew = true;
  for (const { from, to } of shown) {
    for (let at = from; at < to; at++) {
      if (/\s/.test(text[at])) {
        isNew = true;
        continue;
      }
      if (isNew) words.push({ word: '', from: at, to: at });
      const last = words[words.length - 1];
      last.word += text[at];
      last.to = at + 1;
      isNew = false;
    }
  }
  const drawn = words.map(({ word, ...place }) => ({ word: plain(word), place }));
  let next = 0;
  return said.split(/\s+/).map((one) => {
    const wanted = plain(one);
    if (!wanted) return null;
    for (let at = next; at < Math.min(drawn.length, next + lookAhead); at++) {
      if (drawn[at].word !== wanted) continue;
      next = at + 1;
      return drawn[at].place;
    }
    return null;
  });
}
