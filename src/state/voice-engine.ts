import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type * as Ort from 'onnxruntime-react-native';
import { NativeModules } from 'react-native';

import { britishDictionary } from '@/domain/british';
import { letterSounds, unpackNumbers } from '@/domain/letter-sounds';
import { readAloud, spellNumbers, type Dictionary } from '@/domain/read-aloud';
import { voicePacks, type PackId, type SpeakerId } from '@/domain/voice-packs';
import { toVoiceNumbers, type SoundStyle } from '@/domain/voice-sounds';
import { toWav } from '@/domain/wav';

import { moreVoices } from './more-voices';
import { phonon } from './phonon';

/** Runs a downloaded voice on the phone. Nothing it reads leaves the phone. */
const runtime = ((): typeof Ort | null => {
  // Expo Go doesn't have this part, and loading it there would stop the app.
  if (!NativeModules.Onnxruntime) return null;
  try {
    return require('onnxruntime-react-native');
  } catch {
    return null;
  }
})();
export const canSpeak = runtime !== null;

const soundRate = 24_000;
const styleSize = 256;

const speakers: Partial<Record<SpeakerId, { file: number; rows: number }>> = {
  bella: { file: require('@/assets/voices/bella.bin'), rows: 400 },
  hugo: { file: require('@/assets/voices/hugo.bin'), rows: 400 },
  heart: { file: require('@/assets/voices/heart.bin'), rows: 510 },
  michael: { file: require('@/assets/voices/michael.bin'), rows: 510 },
  emma: { file: require('@/assets/voices/emma.bin'), rows: 510 },
  isabella: { file: require('@/assets/voices/isabella.bin'), rows: 510 },
  george: { file: require('@/assets/voices/george.bin'), rows: 510 },
  fable: { file: require('@/assets/voices/fable.bin'), rows: 510 },
};

async function openAsset(asset: number): Promise<File> {
  const { localUri, uri } = await Asset.fromModule(asset).downloadAsync();
  return new File(localUri ?? uri);
}

let dictionary: Promise<Dictionary> | null = null;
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
function loadStyle(id: SpeakerId): Promise<Float32Array> {
  const known = styles.get(id);
  if (known) return known;
  const found = speakers[id];
  if (!found) return Promise.reject(new Error('This speaker has no style.'));
  const { file, rows } = found;
  const style = openAsset(file)
    .then((asset) => asset.bytes())
    .then((bytes) => unpackNumbers(bytes, [rows * styleSize], Int16Array)[0]);
  styles.set(id, style);
  style.catch(() => styles.delete(id));
  return style;
}

/** One voice at a time, because each takes a lot of memory. */
let loaded: { path: string; session: Promise<Ort.InferenceSession> } | null = null;
/** A voice that reads by itself. Each keeps its own memory. */
let reading: 'phonon' | 'pocket' | 'qwen' | null = null;
/** Work waits its turn, so a voice is never removed from memory while it talks. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const mine = turn.then(work, work);
  turn = mine.catch(() => undefined);
  return mine;
};

async function unload() {
  const old = loaded;
  loaded = null;
  await old?.session.then(
    (session) => session.release(),
    () => undefined,
  );
  if (reading) await (reading === 'phonon' ? phonon : moreVoices)?.rest();
  reading = null;
}

async function load(path: string): Promise<Ort.InferenceSession> {
  if (loaded?.path !== path) {
    await unload();
    loaded = {
      path,
      session: runtime!.InferenceSession.create(path.replace('file://', ''), {
        executionProviders: ['cpu'],
        graphOptimizationLevel: 'all',
      }),
    };
  }
  try {
    return await loaded!.session;
  } catch (error) {
    loaded = null;
    throw error;
  }
}

/** Gives the memory back. The next sentence loads the voice again. */
export const restVoice = () => (loaded || reading ? inTurn(unload) : Promise.resolve());

export type Line = {
  packId: PackId;
  path: string;
  speaker: SpeakerId;
  speed: number;
  text: string;
};

/** Says which part was slow or went wrong. ONNX Runtime fails with plain text instead of an Error. */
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

/** For voices that read the words by themselves. Null when it was stopped on the way. */
async function sayByItself({ packId, path, speaker, text }: Line, isWanted: () => boolean) {
  if (packId !== 'phonon' && packId !== 'pocket' && packId !== 'qwen')
    throw new Error('This voice needs its words spelled out.');
  const engine = packId === 'phonon' ? phonon : moreVoices;
  if (!engine) throw new Error('This phone can’t run the voice.');
  if (reading !== packId) await unload();
  reading = packId;
  const { id, name, called = id } = voicePacks[packId].voices.find((voice) => voice.id === speaker)!;
  const look = setInterval(() => isWanted() || engine.stop(), 100);
  try {
    const sound = await during(
      'Talking',
      packId === 'phonon'
        ? phonon!.speak(path, name, text)
        : moreVoices!.speak(packId, path, called, spellNumbers(text)),
    );
    // A copy, because four bytes in a row have to start at the right place.
    return sound && [new Float32Array(sound.slice().buffer)];
  } finally {
    clearInterval(look);
  }
}

async function sayWithSounds(line: Line, writing: SoundStyle, isWanted: () => boolean) {
  const [words, style, session] = await Promise.all([
    during('Opening the word list', loadDictionary()),
    during('Opening the speaker', loadStyle(line.speaker)),
    during('Opening the voice', load(line.path)),
  ]);
  const said = writing === 'british' ? britishDictionary(words) : words;
  const [idsName, styleName, speedName] = session.inputNames;
  const { Tensor } = runtime!;
  const parts: Float32Array[] = [];
  for (const numbers of toVoiceNumbers(readAloud(line.text, said), writing)) {
    if (!isWanted()) return null;
    const ids = [0, ...numbers, ...(writing === 'kitten' ? [10, 0] : [0])];
    const row = Math.min(numbers.length, style.length / styleSize - 1) * styleSize;
    const answer = await during(
      'Talking',
      session.run({
        [idsName]: new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
        [styleName]: new Tensor('float32', style.slice(row, row + styleSize), [1, styleSize]),
        [speedName]: new Tensor('float32', Float32Array.of(line.speed), [1]),
      }),
    );
    parts.push(answer[session.outputNames[0]].data as Float32Array);
  }
  return parts;
}

/** The sound file for one line, or null when nobody waits for it any more. */
export const makeSound = (line: Line, isWanted: () => boolean) =>
  inTurn(async (): Promise<{ wav: Uint8Array; seconds: number } | null> => {
    if (!isWanted()) return null;
    const { style: usual, voices } = voicePacks[line.packId];
    const style = voices.find(({ id }) => id === line.speaker)?.style ?? usual;
    const parts = await (style ? sayWithSounds(line, style, isWanted) : sayByItself(line, isWanted));
    if (!parts) return null;
    const samples = parts.reduce((sum, { length }) => sum + length, 0);
    if (samples === 0) throw new Error('There was nothing to say.');
    return { wav: toWav(parts, soundRate), seconds: samples / soundRate };
  });
