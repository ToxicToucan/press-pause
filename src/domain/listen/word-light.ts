/**
 * Finds when each word is said, for a voice that doesn't tell. It knows about how long each word takes and
 * whether the voice may breathe after it, and hears where the sound is quiet. The words are spread over the
 * parts between the quiet moments, so that every part gets the words that fill it best.
 */

import type { Sound } from './read-aloud';
import { writeWord } from './voice-sounds';

/** Seconds a word should take, and whether a comma or something like it follows. */
export type Expected = { seconds: number; isPause: boolean };

const rate = 24_000;
const step = 0.01;
/** Shorter ones are only the closed lips of a P or a T. */
const shortestQuiet = 0.07;
/** Below this there is no voice at all. Sound goes up to 32,767. */
const silence = 100;
const mostWords = 150;

/** From and to of each part that isn't quiet, in seconds. */
export function loudParts(sound: Int16Array): { from: number; to: number }[] {
  const size = rate * step;
  const count = Math.floor(sound.length / size);
  const levels = Array.from({ length: count }, (_, number) => {
    let sum = 0;
    for (let at = number * size; at < (number + 1) * size; at++) sum += sound[at] * sound[at];
    return Math.sqrt(sum / size);
  });
  // A little under the usual loudness of this voice, so a quiet one works too.
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(count * 0.9)] ?? 0;
  if (loud < silence) return [];
  const parts: { from: number; to: number }[] = [];
  levels.forEach((level, number) => {
    if (level < loud * 0.035) return;
    const from = number * step;
    const last = parts.at(-1);
    if (last && from - last.to < shortestQuiet) last.to = from + step;
    else parts.push({ from, to: from + step });
  });
  return parts.filter(({ from, to }) => to - from >= 0.03);
}

/** When each of these words is said in this sound. */
export function placeWords(words: Expected[], sound: Int16Array): { from: number; to: number }[] {
  const heard = loudParts(sound);
  // Trying every way takes too long for a page without a full stop, so there the words are only spread evenly.
  const parts =
    words.length > mostWords && heard.length > 1 ? [{ from: heard[0].from, to: heard.at(-1)!.to }] : heard;
  if (words.length === 0) return [];
  if (parts.length === 0) return words.map(() => ({ from: 0, to: 0 }));
  const sums = [0];
  /** How many pauses there are before each word. */
  const pauses = [0];
  for (const { seconds, isPause } of words) {
    sums.push(sums.at(-1)! + Math.max(0.03, seconds));
    pauses.push(pauses.at(-1)! + Number(isPause));
  }
  const spoken = parts.reduce((sum, { from, to }) => sum + to - from, 0);
  const pace = spoken / sums.at(-1)!;

  // best[word][part]: the cheapest way to have said that many words by the end of that part.
  type Way = { cost: number; word: number; part: number };
  const best: Way[][] = Array.from({ length: words.length + 1 }, () => []);
  best[0][0] = { cost: 0, word: 0, part: 0 };
  for (let part = 1; part <= parts.length; part++) {
    for (let word = 1; word <= words.length; word++) {
      let found: Way | undefined;
      // Up to four parts can hold the same words, when the quiet between them was inside a word.
      for (let before = Math.max(0, part - 4); before < part; before++) {
        let inside = 0;
        for (let at = before + 1; at < part; at++) inside += parts[at].from - parts[at - 1].to;
        const length = parts[part - 1].to - parts[before].from - inside;
        // From one word to ever more of them. Once they are so many that they alone cost more than the best
        // way so far, even more words can't be better.
        for (let first = word - 1; first >= 0; first--) {
          const wanted = (sums[word] - sums[first]) * pace;
          const off = (length - wanted) ** 2 / (0.01 + wanted * 0.03);
          if (found && wanted > length && off + inside * 6 > found.cost) break;
          const way = best[first][before];
          if (!way) continue;
          const missed = pauses[Math.max(first, word - 1)] - pauses[first];
          const cost =
            way.cost +
            off +
            inside * 6 +
            missed * 1 +
            (word < words.length && !words[word - 1].isPause ? 2 : 0);
          if (!found || cost < found.cost) found = { cost, word: first, part: before };
        }
      }
      if (found) best[word][part] = found;
    }
  }

  const times = words.map(() => ({ from: 0, to: 0 }));
  let [word, part] = [words.length, parts.length];
  while (word > 0 && part > 0) {
    const way = best[word][part];
    const [from, to] = [parts[way.part].from, parts[part - 1].to];
    const scale = (to - from) / (sums[word] - sums[way.word]);
    for (let at = way.word; at < word; at++) {
      times[at] = {
        from: from + (sums[at] - sums[way.word]) * scale,
        to: from + (sums[at + 1] - sums[way.word]) * scale,
      };
    }
    [word, part] = [way.word, way.part];
  }
  return times;
}

/** How long each sound of the alphabet of `writeWord` takes, in thousandths of a second. Measured with Kokoro. */
const lengths: Record<string, number> = {
  A: 79,
  I: 100,
  Q: 73,
  O: 73,
  W: 67,
  Y: 67,
  a: 44,
  æ: 60,
  b: 52,
  d: 77,
  f: 90,
  h: 41,
  i: 41,
  j: 39,
  k: 49,
  l: 48,
  m: 47,
  n: 61,
  p: 59,
  s: 74,
  t: 80,
  u: 29,
  v: 40,
  w: 29,
  z: 89,
  ð: 27,
  ŋ: 46,
  ɐ: 33,
  ɑ: 54,
  ɒ: 54,
  ɔ: 46,
  ə: 58,
  ɛ: 56,
  ɜ: 45,
  ɡ: 62,
  ɪ: 55,
  ɹ: 42,
  ʃ: 70,
  ʊ: 42,
  ʌ: 48,
  ʧ: 113,
  ʤ: 90,
  ˈ: 64,
  ˌ: 37,
  ː: 67,
  θ: 60,
  ᵊ: 55,
};
/** The moment from one word to the next. */
const between = 0.03;
/** A word before a pause is said slower. */
const slower = 1.15;

/** What `placeWords` needs to know of each word. A word with nothing to say, such as a dash, takes no time. */
export function expectedOf(count: number, sounds: Sound[]): Expected[] {
  const words = Array.from({ length: count }, (): Expected => ({ seconds: 0, isPause: false }));
  for (const sound of sounds) {
    const word = words[sound.word];
    if ('mark' in sound) word.isPause = true;
    else
      word.seconds +=
        between +
        [...writeWord(sound.phones, 'british')].reduce((sum, one) => sum + (lengths[one] ?? 50), 0) / 1000;
  }
  return words.map(({ seconds, isPause }, at) => ({
    seconds: isPause || at === count - 1 ? seconds * slower : seconds,
    isPause,
  }));
}
