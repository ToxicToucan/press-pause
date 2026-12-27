import type { Sound } from './read-aloud';

/** The two voices were taught with slightly different ways of writing sounds down. */
export type SoundStyle = 'kitten' | 'kokoro' | 'british';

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
  kitten: {
    AA: 'ɑː',
    AE: 'æ',
    AH: 'ʌ',
    AO: 'ɔː',
    AW: 'aʊ',
    AY: 'aɪ',
    EH: 'ɛ',
    ER: 'ɜː',
    EY: 'eɪ',
    IH: 'ɪ',
    IY: 'iː',
    OW: 'oʊ',
    OY: 'ɔɪ',
    UH: 'ʊ',
    UW: 'uː',
    AH0: 'ə',
    ER0: 'ɚ',
    IY0: 'i',
  },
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
const joined = {
  kitten: { CH: 'tʃ', JH: 'dʒ' },
  kokoro: { CH: 'ʧ', JH: 'ʤ' },
  british: { CH: 'ʧ', JH: 'ʤ' },
};
const weight: Record<string, string> = { '0': '', '1': 'ˈ', '2': 'ˌ' };

/** One word in the letters the voice knows, such as "wˈɔɾəɹ" for "water". */
export function writeWord(phones: string[], style: SoundStyle): string {
  let written = '';
  phones.forEach((phone, at) => {
    const before = phones[at - 1];
    const after = phones[at + 1];
    if (/\d$/.test(phone)) {
      const kind = phone.slice(0, -1);
      const endsInL = style !== 'kitten' && phone === 'AH0' && after === 'L' && at === phones.length - 2;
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
      written += consonants[phone] ?? joined[style][phone as 'CH' | 'JH'] ?? '';
    }
  });
  return written;
}

/** Both voices number their letters the same way. Only the ones used here are listed. */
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

/** Longer than this and the voices get worse, then stop. */
const longest = 300;

/** What the voice gets: lists of numbers, one for each stretch it says in one go. */
export function toVoiceNumbers(sounds: Sound[], style: SoundStyle): number[][] {
  const parts: string[] = [''];
  let pauseAt = 0;
  for (const sound of sounds) {
    const now = parts[parts.length - 1];
    if ('mark' in sound) {
      parts[parts.length - 1] = now + sound.mark;
      pauseAt = parts[parts.length - 1].length;
      continue;
    }
    const word = (now ? ' ' : '') + writeWord(sound.phones, style);
    if (now.length + word.length <= longest) {
      parts[parts.length - 1] = now + word;
      continue;
    }
    // Break at the last pause if there was one not too far back.
    const at = pauseAt > longest / 2 ? pauseAt : now.length;
    parts[parts.length - 1] = now.slice(0, at);
    parts.push((now.slice(at) + word).trimStart());
    pauseAt = 0;
  }
  return parts
    .filter((part) => /\p{L}/u.test(part))
    .map((part) =>
      [...part].flatMap((letter) => {
        const found = numbers.get(letter);
        return found === undefined ? [] : [found];
      }),
    );
}
