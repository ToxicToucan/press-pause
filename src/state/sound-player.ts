/** Plays sounds on the phone. The browser has a file of its own, sound-player.web.ts. */

import { Asset } from 'expo-asset';
import { requireOptionalNativeModule } from 'expo';

type SoftSounds = {
  /** Gets files ready, by address. Says how many iOS took. */
  load: (files: string[]) => Promise<number>;
  /** By its place in that list. Returns at once. */
  play: (index: number) => void;
};

/** From modules/soft-sounds. Null where the app was built without it, such as Expo Go. */
const softSounds = requireOptionalNativeModule<SoftSounds>('SoftSounds');

/** Reads the small sounds before they are needed, since a click that comes late feels broken. */
export async function loadSounds(files: number[]): Promise<void> {
  if (!softSounds) return;
  const assets = await Promise.all(files.map((file) => Asset.fromModule(file).downloadAsync()));
  const taken = await softSounds.load(assets.map(({ localUri, uri }) => localUri ?? uri));
  if (taken < files.length) console.warn(`Only ${taken} of ${files.length} sounds can be played.`);
}

export const playSound = (index: number) => softSounds?.play(index);
