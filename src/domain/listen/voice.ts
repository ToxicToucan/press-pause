/** The choices for Listen: voice, speed and how to say names. */

import { ValidationError } from '@/domain/basics/errors';

/** A voice that is installed on this phone. */
export type PhoneVoice = { id: string; name: string; language: string; better: boolean };

/**
 * How many times as fast, and the rate that makes the phone's voices talk at that speed. Apple's
 * rate isn't a plain multiple: scripts/speech-rates.swift measured it. The keys are saved.
 */
export const voiceSpeeds = {
  slow: { label: '0.75×', spoken: 'three quarters', times: 0.75, phoneRate: 0.65 },
  normal: { label: '1×', spoken: 'normal', times: 1, phoneRate: 1 },
  quicker: { label: '1.25×', spoken: 'one and a quarter', times: 1.25, phoneRate: 1.09 },
  fast: { label: '1.5×', spoken: 'one and a half', times: 1.5, phoneRate: 1.17 },
  faster: { label: '1.75×', spoken: 'one and three quarters', times: 1.75, phoneRate: 1.24 },
  fastest: { label: '2×', spoken: 'double', times: 2, phoneRate: 1.31 },
} as const;
export type VoiceSpeed = keyof typeof voiceSpeeds;

/** How a word is written, and how to say it. It changes the sound only. */
export type SayAs = { word: string; say: string };

export type VoiceChoice = {
  voiceId: string | null;
  speed: VoiceSpeed;
  sayAs: SayAs[];
  /** Seconds that back and forward go. */
  skip: number;
};

export const toVoiceSpeed = (saved: string | null): VoiceSpeed =>
  saved !== null && Object.hasOwn(voiceSpeeds, saved) ? (saved as VoiceSpeed) : 'normal';

/** Anything that isn't a list of words is left out, so a damaged setting can't stop the voice. */
export function toSayAs(saved: string | null): SayAs[] {
  try {
    const list: unknown = JSON.parse(saved ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.flatMap((item: Partial<SayAs> | null) =>
      typeof item?.word === 'string' && item.word && typeof item.say === 'string' && item.say
        ? [{ word: item.word, say: item.say }]
        : [],
    );
  } catch {
    return [];
  }
}

/** The list with this word added, in place of what it said before. */
export function addSayAs(list: SayAs[], typed: SayAs): SayAs[] {
  const word = typed.word.normalize('NFC').trim();
  const say = typed.say.trim();
  if (!word) throw new ValidationError('Write the name first.');
  if (!say) throw new ValidationError('Write how to say it.');
  if (word.length > 80 || say.length > 80) throw new ValidationError('Keep each one under 80 characters.');
  return [...withoutSayAs(list, word), { word, say }].sort((a, b) => a.word.localeCompare(b.word));
}

export const withoutSayAs = (list: SayAs[], word: string): SayAs[] =>
  list.filter((other) => other.word.toLowerCase() !== word.toLowerCase());

/** Letters that have capitals, and digits. Japanese has neither, and no spaces between words. */
const continuesWord = (char: string | undefined) =>
  char !== undefined && (char.toLowerCase() !== char.toUpperCase() || /\d/.test(char));

/** A stretch of the text, and what to say in its place when it is a name from the list. */
type SpokenPart = { text: string; instead?: string };

/** The text cut at the names of the list. Whole words only, and the longest name wins. */
export function spokenParts(text: string, list: SayAs[]): SpokenPart[] {
  const from = text.normalize('NFC');
  const longestFirst = [...list].sort((a, b) => b.word.length - a.word.length);
  const parts: SpokenPart[] = [];
  let at = 0;
  while (at < from.length) {
    const found = longestFirst.find(({ word }) => {
      const end = at + word.length;
      return (
        from.slice(at, end).toLowerCase() === word.toLowerCase() &&
        !(continuesWord(word[0]) && continuesWord(from[at - 1])) &&
        !(continuesWord(word.at(-1)) && continuesWord(from[end]))
      );
    });
    const size = found ? found.word.length : 1;
    const piece = from.slice(at, at + size);
    const last = parts.at(-1);
    if (found) parts.push({ text: piece, instead: found.say });
    else if (last && last.instead === undefined) last.text += piece;
    else parts.push({ text: piece });
    at += size;
  }
  return parts;
}

const accents: Record<string, string> = {
  'en-US': 'American English',
  'en-GB': 'British English',
  'en-AU': 'Australian English',
  'en-IN': 'Indian English',
  'en-IE': 'Irish English',
  'en-ZA': 'South African English',
  'en-scotland': 'Scottish English',
  'de-DE': 'German',
  'es-ES': 'Spanish, Spain',
  'es-MX': 'Spanish, Mexico',
  'fr-CA': 'French, Canada',
  'fr-FR': 'French, France',
  'it-IT': 'Italian',
  'ja-JP': 'Japanese',
  'ko-KR': 'Korean',
  'pt-BR': 'Portuguese, Brazil',
  'pt-PT': 'Portuguese, Portugal',
  'zh-CN': 'Chinese, Mainland',
  'zh-TW': 'Chinese, Taiwan',
};
const accentName = (language: string) => accents[language] ?? language;

/** The words around the player's own are English, so those come first. */
export const usualLanguage = 'en-US';

/**
 * The languages the phone has voices for, to pick from. The usual one comes first, then the other kinds of
 * English, then the rest.
 */
export function accentsOf(voices: PhoneVoice[]): { id: string; label: string }[] {
  const rank = (language: string) => (language === usualLanguage ? 0 : language.startsWith('en') ? 1 : 2);
  return [...new Set(voices.map(({ language }) => language))]
    .map((id) => ({ id, label: accentName(id) }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.label.localeCompare(b.label));
}

/** iPhones have a set of joke voices, such as bells and robots. They go last. */
const isNovelty = ({ id }: PhoneVoice) => id.startsWith('com.apple.speech.synthesis.voice');

/** The voices of one language: the good ones first, and joke voices last. */
export const voicesFor = (voices: PhoneVoice[], language: string): PhoneVoice[] =>
  voices
    .filter((voice) => voice.language === language)
    .sort(
      (a, b) =>
        Number(isNovelty(a)) - Number(isNovelty(b)) ||
        Number(b.better) - Number(a.better) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );

/**
 * Android's voices are called things such as "en-us-x-iob-local", so they get a number instead. Those that send
 * the words to Google are left out, because the app says that nothing is sent.
 */
export function androidVoices(voices: PhoneVoice[]): PhoneVoice[] {
  const seen = new Map<string, number>();
  return voices
    .filter(({ id }) => !/network/i.test(id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((voice) => {
      const number = (seen.get(voice.language) ?? 0) + 1;
      seen.set(voice.language, number);
      return { ...voice, name: `Voice ${number}`, better: false };
    });
}
