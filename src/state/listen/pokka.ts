/** Connects to the voice Pokka, and gives it the two voices that come with the app: Reaper and Narrator. */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

import { PokkaPieces } from '@/domain/listen/pokka-pieces';
import type { PackSpeaker, SpeakerId } from '@/domain/listen/voice-packs';

declare class Pokka extends NativeModule {
  isSupported(): boolean;
  /** Opens the voice, which is quick. It throws when a file is missing or broken. */
  prepare(folder: string): Promise<void>;
  /**
   * Starts to say a text under a number of its own. A temperature of 0 is the usual one. `finish` can change
   * how the whole line sounds, as PokkaFinish in pokka.h says, and is empty here.
   */
  start(
    id: number,
    folder: string,
    speaker: string,
    text: string,
    temperature: number,
    finish: number[],
  ): void;
  /** What was made since the last time. It waits when there is nothing yet. See pokka-pieces.ts. */
  next(id: number): Promise<Uint8Array>;
  stop(id: number): void;
  rest(): Promise<void>;
}

const found = requireOptionalNativeModule<Pokka>('Pokka');

/** From modules/pokka. Null before iOS 18, and where the app was built without it, such as Expo Go. */
export const pokka = found?.isSupported() ? found : null;

/** Made from recordings of the owner's own, so they are in no download. They are small. */
const ownVoices: Partial<Record<SpeakerId, number>> = {
  reaper: require('@/assets/voices/pokka/reaper.bin'),
  narrator: require('@/assets/voices/pokka/narrator.bin'),
};

/**
 * Puts one of them where Pokka looks for its speakers. It only looks there when it opens, so it closes after
 * a new one. iOS can clear the folder at any time, and a new version of the app can have a better one.
 */
async function placeOwnVoice(folder: string, { id, called }: PackSpeaker): Promise<void> {
  const own = ownVoices[id];
  if (own === undefined) return;
  const { localUri, uri } = await Asset.fromModule(own).downloadAsync();
  const from = new File(localUri ?? uri);
  const to = new File(folder.replace(/\/$/, ''), 'voices', 'presets', `${called}.safetensors`);
  if (to.exists && to.size === from.size) return;
  if (to.exists) to.delete();
  await to.write(await from.bytes());
  await pokka?.rest();
}

let last = 0;

/** Says one line. Null when nobody waits for it any more. */
export async function sayWithPokka(
  folder: string,
  speaker: PackSpeaker,
  text: string,
  isWanted: () => boolean,
): Promise<ReturnType<PokkaPieces['result']> | null> {
  if (!pokka) throw new Error('This phone can’t run the voice.');
  await placeOwnVoice(folder, speaker);
  if (!isWanted()) return null;
  const id = ++last;
  pokka.start(id, folder, speaker.called ?? speaker.id, text, speaker.temperature ?? 0, []);
  const look = setInterval(() => isWanted() || pokka.stop(id), 100);
  try {
    const pieces = new PokkaPieces();
    while (!pieces.isEnded) pieces.take(await pokka.next(id));
    return pieces.result();
  } catch (error) {
    // Stopping it ends in an error too, and that one is no news.
    if (!isWanted()) return null;
    throw error;
  } finally {
    clearInterval(look);
    pokka.stop(id);
  }
}
