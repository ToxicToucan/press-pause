/** When each word of a line is said. */

import { britishDictionary } from './british';
import { readAloud, type Dictionary } from './read-aloud';
import { wordAt } from './speech';
import { wordTimes, type VoicePiece } from './voice-sounds';
import { expectedOf, placeWords } from './word-light';
import type { HeardWord } from './pokka-pieces';

/** A word of the spoken text by its number, and the second it starts at. In the order they are said. */
export type WordTime = { word: number; at: number };

const soundRate = 24_000;

/** The light goes on a little early. Seeing a word after hearing it feels late, and before it doesn't. */
const early = 0.04;

/** The word that is said so many seconds into a line. Null when the voice doesn't tell. */
export const wordNow = (times: WordTime[], seconds: number): number | null =>
  (times.findLast(({ at }) => at <= seconds + early) ?? times[0])?.word ?? null;

/** Where to start again so that the word that was being said is heard whole. */
export const startOfWord = (times: WordTime[], seconds: number): number =>
  Math.max(0, (times.findLast(({ at }) => at <= seconds + early)?.at ?? 0) - early);

/** Kokoro says how long each sound takes. `timing` is as `Spoken` in modules/more-voices/ios has it. */
export function kokoroTimes(pieces: VoicePiece[], timing: Int32Array): WordTime[] {
  const times: WordTime[] = [];
  let at = 0;
  for (const piece of pieces) {
    const [start, count] = [timing[at], timing[at + 1]];
    if (count === undefined) break;
    const steps = [...timing.slice(at + 2, at + 2 + count)];
    for (const { word, from } of wordTimes(piece, steps)) {
      // A long word can go on in the next piece, and has begun already then.
      if (times.at(-1)?.word !== word) times.push({ word, at: start / soundRate + from });
    }
    at += 2 + count;
  }
  return times;
}

/** Pokka says it by the letters of the text. */
export const pokkaTimes = (text: string, words: HeardWord[]): WordTime[] =>
  words.map(([letter, , from]) => ({ word: wordAt(text, letter), at: from }));

/** For a voice that doesn't tell: worked out from how long the words are and where the sound is quiet. */
export function guessTimes(
  words: string[],
  samples: Float32Array,
  dictionary: Dictionary,
  isBritish: boolean,
): WordTime[] {
  const sounds = readAloud(words, isBritish ? britishDictionary(dictionary) : dictionary);
  const loud = Int16Array.from(samples, (value) => Math.max(-1, Math.min(1, value)) * 32_767);
  return placeWords(expectedOf(words.length, sounds), loud).map(({ from }, word) => ({ word, at: from }));
}
