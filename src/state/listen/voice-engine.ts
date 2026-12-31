/** Turns one line of text into sound with a downloaded voice. */

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { britishDictionary } from '@/domain/listen/british';
import { letterSounds, unpackNumbers } from '@/domain/listen/letter-sounds';
import { readAloud, spellNumbers, type Dictionary } from '@/domain/listen/read-aloud';
import { voicePacks, type PackId, type SpeakerId } from '@/domain/listen/voice-packs';
import { toVoiceNumbers, type SoundStyle } from '@/domain/listen/voice-sounds';
import { toWav } from '@/domain/basics/wav';

import { moreVoices } from './kokoro-and-pocket';
import { phonon } from './phonon';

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

const engineOf = (id: PackId) => (id === 'phonon' ? phonon : moreVoices);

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
  const numbers = toVoiceNumbers(readAloud(text, said), writing);
  const styles = numbers.map(({ length }) => {
    const row = Math.min(length, styleRows - 1) * styleSize;
    return [...style.subarray(row, row + styleSize)];
  });
  return { numbers, styles };
}

/** Its samples, or null when it was stopped on the way. */
async function say(line: Line, isWanted: () => boolean): Promise<Float32Array | null> {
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
  const look = setInterval(() => isWanted() || engine.stop(), 100);
  try {
    const sound = await during(
      'Talking',
      packId === 'phonon'
        ? phonon!.speak(path, name, text)
        : sounds
          ? moreVoices!.speakSounds(packId, path, sounds.numbers, sounds.styles)
          : moreVoices!.speak(packId, path, called, spellNumbers(text)),
    );
    // A copy, because four bytes in a row have to start at the right place.
    return sound && new Float32Array(sound.slice().buffer);
  } finally {
    clearInterval(look);
  }
}

/** The sound file for one line, or null when nobody waits for it any more. */
export const makeSound = (line: Line, isWanted: () => boolean) =>
  inTurn(async (): Promise<{ wav: Uint8Array; seconds: number } | null> => {
    if (!isWanted()) return null;
    const samples = await say(line, isWanted);
    if (!samples) return null;
    if (samples.length === 0) throw new Error('There was nothing to say.');
    return { wav: toWav([samples], soundRate), seconds: samples.length / soundRate };
  });
