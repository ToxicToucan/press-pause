/**
 * Turns the player's words into sounds for a downloaded voice. The iPhone's own voices do this
 * themselves. Sounds are written as in the CMU Pronouncing Dictionary, such as "K AE1 S AH0 L",
 * where a number after a vowel says how much weight it has.
 */

import { soundsHere } from './same-spelling';

/**
 * Sounds of one word, or a mark such as a comma that makes the voice pause. `word` is the place in the line of
 * the word it belongs to, so the light finds it again.
 */
export type Sound = { phones: string[]; word: number } | { mark: string; word: number };

export type Dictionary = {
  /** Null when the word isn't in it. */
  find: (word: string) => string[] | null;
  /** The best guess from how it is spelled. Names in games are mostly made up. */
  guess: (word: string) => string[];
  /** From American sounds to the way this list says them. */
  turn?: (word: string, phones: string[]) => string[];
};

const ones = (
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen ' +
  'sixteen seventeen eighteen nineteen'
).split(' ');
const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const groups: [number, string][] = [
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
  [1e3, 'thousand'],
  [100, 'hundred'],
];

/**
 * A whole number in English words, such as "one hundred twenty". It takes off the largest group that fits
 * and calls itself for what is left.
 */
export function numberWords(value: number): string {
  if (value < 20) return ones[value];
  for (const [size, name] of groups) {
    if (value < size) continue;
    const rest = value % size;
    return `${numberWords(Math.floor(value / size))} ${name}${rest ? ` ${numberWords(rest)}` : ''}`;
  }
  const rest = value % 10;
  return tens[Math.floor(value / 10)] + (rest ? ` ${ones[rest]}` : '');
}

const digitByDigit = (digits: string) => [...digits].map((digit) => ones[Number(digit)]).join(' ');

/** Long codes are read one digit at a time, and so are ones that start with a zero. */
function wholeWords(digits: string): string {
  const plain = digits.replaceAll(',', '');
  if (plain.length > 15 || (plain.length > 1 && plain.startsWith('0'))) return digitByDigit(plain);
  const value = Number(plain);
  const isYear = /^(19|20)\d\d$/.test(digits) && value % 1000 >= 10;
  if (!isYear) return numberWords(value);
  const end = value % 100;
  return `${numberWords(Math.floor(value / 100))} ${
    end === 0 ? 'hundred' : end < 10 ? `oh ${ones[end]}` : numberWords(end)
  }`;
}

const ordinals: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};
const ordinalWords = (digits: string) =>
  numberWords(Number(digits)).replace(
    /[a-z]+$/,
    (last) => ordinals[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`),
  );

const money: Record<string, string> = {
  $: 'dollar',
  '€': 'euro',
  '£': 'pound',
};
const number = String.raw`\d{1,3}(?:,\d{3})+|\d+`;
/** Numbers and signs as words. */
const sayNumbers = (text: string) =>
  text
    .replace(/\b(\d{1,2}):(\d\d)\b/g, (_, hour: string, minute: string) =>
      [
        numberWords(Number(hour)),
        minute === '00' ? "o'clock" : minute.startsWith('0') ? `oh ${ones[Number(minute)]}` : minute,
      ].join(' '),
    )
    .replace(/(\d)\s*\/\s*(?=\d)/g, '$1 out of ')
    .replace(/(\d)\s*[-–]\s*(?=\d)/g, '$1 to ')
    .replace(
      new RegExp(String.raw`([$€£])(${number})(?!\d|[.,]\d)`, 'g'),
      (_, sign: string, amount: string) => `${amount} ${money[sign]}${amount === '1' ? '' : 's'}`,
    )
    .replace(/(^|\s)[-−](?=\d)/g, '$1minus ')
    .replace(/\+(?=\d)/g, ' plus ')
    .replace(/#(?=\d)/g, 'number ')
    .replace(/\b[x×](?=\d)/gi, 'times ')
    .replace(/(\d)[x×](?![a-z\d])/gi, '$1 times')
    .replace(/(\d)\s*%/g, '$1 percent')
    .replace(/\b(\d{1,9})(?:st|nd|rd|th)\b/gi, (_, digits: string) => ` ${ordinalWords(digits)} `)
    .replace(
      new RegExp(String.raw`(${number})(?:\.(\d+))?`, 'g'),
      (_, whole: string, part?: string) =>
        ` ${wholeWords(whole)}${part ? ` point ${digitByDigit(part)}` : ''} `,
    );

/** For voices that read by themselves, so all of them say a number the same way. */
export const spellNumbers = (text: string) =>
  sayNumbers(text)
    .replace(/ {2,}/g, ' ')
    .replace(/ (?=[.,!?;:)])/g, '')
    .replace(/\( /g, '(')
    .trim();

/** Short forms that would sound odd. */
const shortForms: Record<string, string> = {
  kg: 'kilograms',
  km: 'kilometers',
  lvl: 'level',
  vs: 'versus',
};

/** Letters that don't come apart into a plain one and an accent. */
const otherLetters: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'th',
  þ: 'th',
  ı: 'i',
};
/**
 * Letters without their accents, because the voice only learned a to z. `NFKD` splits "é" into "e" and an
 * accent, and the accent is then taken out. Letters such as "ß" don't split, so they have a list.
 */
const plainLetters = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[ßæœøłđðþı]/gi, (letter) => {
      const plain = otherLetters[letter.toLowerCase()];
      return letter === letter.toLowerCase() ? plain : plain[0].toUpperCase() + plain.slice(1);
    });

/**
 * These voices only know English spelling. Anything with other letters, such as Japanese, is
 * left to the phone's voice, because leaving words out would change what the player wrote.
 */
export const canReadAloud = (text: string): boolean => {
  const plain = plainLetters(text);
  // In two steps, because Hermes gets /[^\\P{L}a-z]/iu wrong and lets every letter through.
  return /[a-z\d]/i.test(plain) && !/\p{L}/u.test(plain.replace(/[a-z]/gi, ''));
};

/** Small words that are said lightly in a sentence. */
const light = new Set(
  (
    'a an and are as at be been but by can could did do for from had has have he her him his i if in into ' +
    'is it its just me my of on or our she so some than that the their them then there they this to us was ' +
    'we were what when where which who will with would you your'
  ).split(' '),
);
const lightly = (phones: string[]) => phones.map((phone) => phone.replace(/[12]$/, '0'));

const roman = { I: 1, V: 5, X: 10 };
/** The seven in "Final Fantasy VII". Null when it isn't one, such as "VV". */
function romanNumber(word: string): number | null {
  if (!/^(?=..)X{0,3}(IX|IV|V?I{0,3})$/.test(word)) return null;
  const values = [...word].map((letter) => roman[letter as keyof typeof roman]);
  return values.reduce((sum, value, at) => sum + (value < (values[at + 1] ?? 0) ? -value : value), 0);
}

/** "'s" and "s" sound like the letter before them. */
function withS(phones: string[]): string[] {
  const last = phones.at(-1) ?? '';
  if (/^(S|Z|SH|ZH|CH|JH)$/.test(last)) return [...phones, 'IH0', 'Z'];
  return [...phones, /^(P|T|K|F|TH)$/.test(last) ? 'S' : 'Z'];
}

/**
 * The sounds of one word: from the word list, as initials, as an ending on a known word, or else
 * guessed.
 */
function sayWord(word: string, { find, guess }: Dictionary): string[][] {
  const again = (part: string) => sayWord(part, { find, guess });
  const letters = (part: string) =>
    [...part.toLowerCase()].map((letter) => find(`${letter}.`) ?? guess(letter));

  const counted = romanNumber(word);
  if (counted !== null) return numberWords(counted).split(' ').flatMap(again);

  const low = word.toLowerCase();
  const initials = /^([A-Z]{2,5})('?s)?$/.exec(word);
  if (initials) {
    const [, caps, ending] = initials;
    const isWord = find(caps.toLowerCase()) !== null && /[AEIOUY]/.test(caps);
    if (!isWord && (caps.length <= 3 || !/[AEIOUY]/.test(caps))) {
      const said = letters(caps);
      return ending ? [...said.slice(0, -1), withS(said.at(-1)!)] : said;
    }
  }

  if (Object.hasOwn(shortForms, low)) return again(shortForms[low]);
  const known = find(low);
  if (known) return [light.has(low) ? lightly(known) : known];
  const owner = /^(.+)'s$/.exec(word);
  if (owner) {
    const said = again(owner[1]);
    return [...said.slice(0, -1), withS(said.at(-1)!)];
  }
  // "SteamDeck", but not "McCloud".
  const joined = /^(?!Mc|Mac)(\w*[a-z]{2})([A-Z]\w+)$/.exec(word);
  if (joined) return [...again(joined[1]), ...again(joined[2])];
  // Many made-up places are two real words, such as "Elderwood".
  for (let at = low.length - 4; at >= 4; at--) {
    const first = find(low.slice(0, at));
    const second = first && find(low.slice(at));
    if (second) return [[...first, ...second.map((phone) => phone.replace('1', '2'))]];
  }
  const bare = low.replace(/[^a-z]/g, '');
  return bare ? [guess(bare)] : [];
}

const vowel = /\d$/;

/** Turns words into sounds and pauses. Each sound knows its word, so the light finds it again. */
export function readAloud(words: string[], dictionary: Dictionary): Sound[] {
  const sounds: Sound[] = [];
  words.forEach((text, word) => {
    const here = soundsHere(words, word);
    const said = sayNumbers(
      plainLetters(text.replace(/[‘’ʼ`]/g, "'"))
        .replace(/&/g, ' and ')
        .replace(/@/g, ' at '),
    );
    for (const [part] of said.matchAll(/[a-z]+(?:'[a-z]+)*|\.{3}|[.,!?;:—–()]/gi)) {
      if (here && /[a-z]/i.test(part)) {
        sounds.push({ phones: dictionary.turn?.(part.toLowerCase(), here) ?? here, word });
        continue;
      }
      if (/[a-z]/i.test(part)) {
        sounds.push(...sayWord(part, dictionary).map((phones) => ({ phones, word })));
        continue;
      }
      const mark = part === '...' ? '…' : /[()–]/.test(part) ? ',' : part;
      const last = sounds.at(-1);
      // One pause is enough, and a voice shouldn't start with one.
      if (last && !('mark' in last)) sounds.push({ mark, word });
      else if (last && /[.!?]/.test(mark)) sounds[sounds.length - 1] = { mark, word };
    }
  });
  // "The" and "to" change before a vowel, as in "the inn".
  return sounds.map((sound, at) => {
    if (!('phones' in sound)) return sound;
    const next = sounds[at + 1];
    const beforeVowel = next !== undefined && 'phones' in next && vowel.test(next.phones[0] ?? '');
    const said = sound.phones.join(' ');
    if (said === 'DH AH0') return { ...sound, phones: ['DH', beforeVowel ? 'IY0' : 'AH0'] };
    if (said === 'T UW0') return { ...sound, phones: ['T', beforeVowel ? 'UW0' : 'AH0'] };
    return sound;
  });
}
