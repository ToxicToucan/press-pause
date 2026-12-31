/** Turns one line of text into sound with a downloaded voice. */

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { britishDictionary } from '@/domain/listen/british';
import { letterSounds, unpackNumbers } from '@/domain/listen/letter-sounds';
import { readAloud, spellNumbers, type Dictionary } from '@/domain/listen/read-aloud';
import { voicePacks, type PackId, type PackSpeaker, type SpeakerId } from '@/domain/listen/voice-packs';
import { wordsOf } from '@/domain/listen/speech';
import { toVoicePieces, type SoundStyle } from '@/domain/listen/voice-sounds';
import { guessTimes, kokoroTimes, pokkaTimes, type WordTime } from '@/domain/listen/word-times';
import { toWav } from '@/domain/basics/wav';

import { moreVoices } from './kokoro-and-pocket';
import { phonon } from './phonon';
import { pokka, sayWithPokka } from './pokka';

/** Runs a downloaded voice on the phone. Nothing it reads leaves the phone. */
const soundRate = 24_000;
/** A speaker has a style for each length of text, up to 510 sounds. */
const styleSize = 256;
const styleRows = 510;

const speakers: Partial<Record<SpeakerId, number>> = {
  heart: require('@/assets/voices/heart.bin'),
  michael: require('@/assets/voices/michael.bin'),
  emma: require('@/assets/voices/emma.bin'),
  isabella: require('@/assets/voices/isabella.bin'),
  george: require('@/assets/voices/george.bin'),
  fable: require('@/assets/voices/fable.bin'),
};

async function openAsset(asset: number): Promise<File> {
  const { localUri, uri } = await Asset.fromModule(asset).downloadAsync();
  return new File(localUri ?? uri);
}

let dictionary: Promise<Dictionary> | null = null;

/** Loads the word list once, and keeps it. */
const loadDictionary = () =>
  (dictionary ??= (async () => {
    const [words, letters] = await Promise.all([
      openAsset(require('@/assets/voices/words.txt')).then((file) => file.text()),
      openAsset(require('@/assets/voices/letters.bin')).then((file) => file.bytes()),
    ]);
    const guess = letterSounds(letters);
    // Guessing takes a moment, and a name comes back in many lines.
    const guessed = new Map<string, string[]>();
    return {
      find: (word: string) => {
        const at = words.indexOf(`\n${word} `);
        return at < 0 ? null : words.slice(at + word.length + 2, words.indexOf('\n', at + 1)).split(' ');
      },
      guess: (word: string) => {
        const sounds = guessed.get(word) ?? guess(word);
        guessed.set(word, sounds);
        return sounds;
      },
    };
  })().catch((error) => {
    dictionary = null;
    throw error;
  }));

/** Gets the word list ready while a voice downloads, so the first sentence comes sooner. */
export const openWords = () =>
  void loadDictionary().catch(() => {
    // The first sentence tries again, and says what went wrong.
  });

const styles = new Map<SpeakerId, Promise<Float32Array>>();
/**
 * The numbers that make a voice sound like this speaker. They are read once. When that fails they are
 * forgotten, so the next try starts afresh.
 */
function loadStyle(id: SpeakerId): Promise<Float32Array> {
  const known = styles.get(id);
  if (known) return known;
  const file = speakers[id];
  if (file === undefined) return Promise.reject(new Error('This speaker has no style.'));
  const style = openAsset(file)
    .then((asset) => asset.bytes())
    .then((bytes) => unpackNumbers(bytes, [styleRows * styleSize], Int16Array)[0]);
  styles.set(id, style);
  style.catch(() => styles.delete(id));
  return style;
}

/** One voice at a time, because each takes a lot of memory. */
let reading: PackId | null = null;
/** Work waits its turn, so a voice is never removed from memory while it talks. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const mine = turn.then(work, work);
  turn = mine.catch(() => undefined);
  return mine;
};

const engineOf = (id: PackId) => (id === 'phonon' ? phonon : id === 'pokka' ? pokka : moreVoices);

async function unload() {
  if (reading) await engineOf(reading)?.rest();
  reading = null;
}

/** Gives the memory back. The next sentence loads the voice again. */
export const restVoice = () => (reading ? inTurn(unload) : Promise.resolve());

export type Line = {
  packId: PackId;
  path: string;
  speaker: SpeakerId;
  text: string;
};

/** A line as a sound file, how long it is, and when each word is said. */
export type LineSound = { wav: Uint8Array; seconds: number; times: WordTime[] };

/** Says which part was slow or went wrong. */
async function during<T>(part: string, work: Promise<T>): Promise<T> {
  const begun = Date.now();
  try {
    const result = await work;
    const seconds = (Date.now() - begun) / 1000;
    if (seconds > 1) console.warn(`${part} took ${seconds.toFixed(1)} seconds.`);
    return result;
  } catch (error) {
    throw new Error(`${part}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The words as numbers for sounds, each piece with the speaker's style for that length. */
async function inSounds({ speaker, text }: Line, writing: SoundStyle) {
  const [words, style] = await Promise.all([
    during('Opening the word list', loadDictionary()),
    during('Opening the speaker', loadStyle(speaker)),
  ]);
  const said = writing === 'british' ? britishDictionary(words) : words;
  const pieces = toVoicePieces(readAloud(wordsOf(text), said), writing);
  const numbers = pieces.map((piece) => piece.numbers);
  const styles = numbers.map(({ length }) => {
    const row = Math.min(length, styleRows - 1) * styleSize;
    return [...style.subarray(row, row + styleSize)];
  });
  return { pieces, numbers, styles };
}

/** A line as sound, and when each of its words is said. Without times the page only marks the whole line. */
type Said = { samples: Float32Array; times: WordTime[] };

/** A copy, because four bytes in a row have to start at the right place. */
const numbersIn = (bytes: Uint8Array) => new Float32Array(bytes.slice().buffer);

/** Phonon and Pocket don't tell when they say a word, so that is worked out from the sound. */
async function withGuess(line: Line, speaker: PackSpeaker, samples: Float32Array): Promise<Said> {
  try {
    const isBritish = speaker.about.startsWith('British');
    return { samples, times: guessTimes(wordsOf(line.text), samples, await loadDictionary(), isBritish) };
  } catch {
    return { samples, times: [] };
  }
}

/** Null when it was stopped on the way. */
async function say(line: Line, isWanted: () => boolean): Promise<Said | null> {
  const { packId, path, text } = line;
  const { style, voices } = voicePacks[packId];
  const speaker = voices.find(({ id }) => id === line.speaker);
  const engine = engineOf(packId);
  if (!engine || !speaker) throw new Error('This phone can’t run the voice.');
  const { id, name, called = id } = speaker;
  const writing = speaker.style ?? style;
  const sounds = writing && (await inSounds(line, writing));
  if (!isWanted()) return null;
  if (reading !== packId) await unload();
  reading = packId;
  if (packId === 'pokka') {
    const said = await during('Talking', sayWithPokka(path, speaker, text, isWanted));
    return said && { samples: said.samples, times: pokkaTimes(text, said.words) };
  }
  const look = setInterval(() => isWanted() || (packId === 'phonon' ? phonon : moreVoices)?.stop(), 100);
  try {
    if (sounds) {
      const made = await during(
        'Talking',
        moreVoices!.speakSounds('kokoro', path, sounds.numbers, sounds.styles),
      );
      if (!made) return null;
      // How many numbers the timing has, the timing, and then the sound.
      const all = made.slice().buffer;
      const [count] = new Int32Array(all, 0, 1);
      const times = kokoroTimes(sounds.pieces, new Int32Array(all, 4, count));
      return { samples: new Float32Array(all, 4 + count * 4), times };
    }
    const made = await during(
      'Talking',
      packId === 'phonon'
        ? phonon!.speak(path, name, text)
        : moreVoices!.speak(packId, path, called, spellNumbers(text)),
    );
    return made && (await withGuess(line, speaker, numbersIn(made)));
  } finally {
    clearInterval(look);
  }
}

/** The sound file for one line, or null when nobody waits for it any more. */
export const makeSound = (line: Line, isWanted: () => boolean) =>
  inTurn(async (): Promise<LineSound | null> => {
    if (!isWanted()) return null;
    const said = await say(line, isWanted);
    if (!said) return null;
    const { samples, times } = said;
    if (samples.length === 0) throw new Error('There was nothing to say.');
    return { wav: toWav([samples], soundRate), seconds: samples.length / soundRate, times };
  });
