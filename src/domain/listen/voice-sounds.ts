/** Looks up how words sound, and turns those sounds into the numbers a voice takes. */

import type { Sound } from './read-aloud';

/** Kokoro writes the sounds of its American and British speakers down in slightly different ways. */
export type SoundStyle = 'kokoro' | 'british';

const consonants: Record<string, string> = {
  B: 'b',
  D: 'd',
  DH: 'ð',
  F: 'f',
  G: 'ɡ',
  HH: 'h',
  K: 'k',
  L: 'l',
  M: 'm',
  N: 'n',
  NG: 'ŋ',
  P: 'p',
  R: 'ɹ',
  S: 's',
  SH: 'ʃ',
  T: 't',
  TH: 'θ',
  V: 'v',
  W: 'w',
  Y: 'j',
  Z: 'z',
  ZH: 'ʒ',
};
const vowels: Record<SoundStyle, Record<string, string>> = {
  kokoro: {
    AA: 'ɑ',
    AE: 'æ',
    AH: 'ʌ',
    AO: 'ɔ',
    AW: 'W',
    AY: 'I',
    EH: 'ɛ',
    ER: 'ɜɹ',
    EY: 'A',
    IH: 'ɪ',
    IY: 'i',
    OW: 'O',
    OY: 'Y',
    UH: 'ʊ',
    UW: 'u',
    AH0: 'ə',
    ER0: 'əɹ',
  },
  // Kokoro's British speakers. OH, EA and IA come from british.ts.
  british: {
    AA: 'ɑː',
    AE: 'a',
    AH: 'ʌ',
    AO: 'ɔː',
    AW: 'W',
    AY: 'I',
    EA: 'ɛː',
    EH: 'ɛ',
    ER: 'ɜː',
    EY: 'A',
    IA: 'ɪə',
    IH: 'ɪ',
    IY: 'iː',
    OH: 'ɒ',
    OW: 'Q',
    OY: 'Y',
    UH: 'ʊ',
    UW: 'uː',
    AH0: 'ə',
    ER0: 'ə',
    IY0: 'i',
  },
};
const joined = { CH: 'ʧ', JH: 'ʤ' };
const weight: Record<string, string> = { '0': '', '1': 'ˈ', '2': 'ˌ' };

/** One word in the letters the voice knows, such as "wˈɔɾəɹ" for "water". */
export function writeWord(phones: string[], style: SoundStyle): string {
  let written = '';
  phones.forEach((phone, at) => {
    const before = phones[at - 1];
    const after = phones[at + 1];
    if (/\d$/.test(phone)) {
      const kind = phone.slice(0, -1);
      const endsInL = phone === 'AH0' && after === 'L' && at === phones.length - 2;
      const sound = vowels[style][phone] ?? vowels[style][kind] ?? '';
      written += weight[phone.at(-1)!] + (endsInL && before && !/\d$/.test(before) ? 'ᵊ' : sound);
    } else if (
      style !== 'british' &&
      phone === 'T' &&
      /(\d|^R)$/.test(before ?? '') &&
      /0$/.test(after ?? '')
    ) {
      // The quick t in "water" and "party".
      written += 'ɾ';
    } else {
      written += consonants[phone] ?? joined[phone as 'CH' | 'JH'] ?? '';
    }
  });
  return written;
}

/** Kokoro's own numbers for its letters. Only the ones used here are listed. */
const numbers = new Map(
  (
    '; 1|: 2|, 3|. 4|! 5|? 6|— 9|… 10|  16|A 24|I 25|O 31|Q 33|W 39|Y 41|ᵊ 42|a 43|b 44|d 46|e 47|f 48|h 50|' +
    'i 51|j 52|k 53|l 54|m 55|n 56|o 57|p 58|s 61|t 62|u 63|v 64|w 65|z 68|ɑ 69|ɒ 71|æ 72|ɔ 76|ð 81|ʤ 82|' +
    'ə 83|ɚ 85|ɛ 86|ɜ 87|ɡ 92|ɪ 102|ŋ 112|θ 119|ɹ 123|ɾ 125|ʃ 131|ʧ 133|ʊ 135|ʌ 138|ʒ 147|' +
    'ˈ 156|ˌ 157|ː 158'
  )
    .split('|')
    .map((pair) => [pair[0], Number(pair.slice(2))] as const),
);

/** It takes 128 at a time, with one at each end. Words leave some room for the marks after them. */
const most = 126;
const longest = 120;

/** What the voice says in one go: its numbers, and which word each of them belongs to. -1 is between two. */
export type VoicePiece = { numbers: number[]; words: number[] };

export function toVoicePieces(sounds: Sound[], style: SoundStyle): VoicePiece[] {
  type Letter = { letter: string; word: number };
  const parts: Letter[][] = [[]];
  let pauseAt = 0;
  const lettersOf = (text: string, word: number) => [...text].map((letter) => ({ letter, word }));
  for (const sound of sounds) {
    const now = parts[parts.length - 1];
    if ('mark' in sound) {
      if (now.length < most) now.push({ letter: sound.mark, word: sound.word });
      pauseAt = now.length;
      continue;
    }
    const written = lettersOf(writeWord(sound.phones, style), sound.word);
    const word = now.length > 0 ? [{ letter: ' ', word: -1 }, ...written] : written;
    if (now.length + word.length <= longest) {
      now.push(...word);
      continue;
    }
    // Break at the last pause if there was one not too far back.
    const at = pauseAt > longest / 3 ? pauseAt : now.length;
    parts[parts.length - 1] = now.slice(0, at);
    const rest = [...now.slice(at), ...word];
    parts.push(rest[0]?.letter === ' ' ? rest.slice(1) : rest);
    pauseAt = 0;
  }
  return parts
    .filter((part) => part.some(({ letter }) => /\p{L}/u.test(letter)))
    .flatMap((part) => {
      const all = part.flatMap(({ letter, word }) => {
        const number = numbers.get(letter);
        return number === undefined ? [] : [{ number, word }];
      });
      // Only a word without an end is still too long.
      return Array.from({ length: Math.ceil(all.length / most) }, (_, at) => {
        const cut = all.slice(at * most, (at + 1) * most);
        return { numbers: cut.map(({ number }) => number), words: cut.map(({ word }) => word) };
      });
    });
}

/** Kokoro counts time in steps of this many seconds, and says how many each number takes. */
const step = 0.025;
/** The first of them is quiet, and the word begins a little before it ends. Kokoro's own code counts it so. */
const early = 3;

/** When each word of a piece is said. `steps` has one more number at each end than the piece. */
export function wordTimes(
  { words }: VoicePiece,
  steps: number[],
): { word: number; from: number; to: number }[] {
  const found: { word: number; from: number; to: number }[] = [];
  let at = Math.max(0, steps[0] - early);
  words.forEach((word, number) => {
    const from = at * step;
    at += steps[number + 1] ?? 0;
    if (word < 0) return;
    const last = found.at(-1);
    if (last?.word === word) last.to = at * step;
    else found.push({ word, from, to: at * step });
  });
  return found;
}
