/** Times how fast a voice talks on this phone. */

import { voicePacks, type PackId } from '@/domain/listen/voice-packs';

import { stopTalking } from './narrator';
import { makeSound, restVoice } from './voice-engine';
import { voiceFile } from './voice-files';

/** Made up, so a test never reads the journal. */
const lines = [
  'You stopped in Lantern Hollow.',
  'Next, ask the ferryman about the moon symbol on the old gate.',
  'You found 17 of 20 lanterns, and the last three are across the river.',
];

/** Seconds until the first words, and seconds of work for each second of speech after that. */
export type VoiceSpeedResult = { first: number; perSecond: number };

/** Times a voice from a cold start, without a sound. Null when it was called off. */
export async function timeVoice(packId: PackId, isWanted: () => boolean): Promise<VoiceSpeedResult | null> {
  const path = voiceFile(packId);
  if (!path) throw new Error('The voice is not on the phone.');
  stopTalking();
  await restVoice();
  const { id: speaker } = voicePacks[packId].voices[0];
  const took: number[] = [];
  let plays = 0;
  for (const text of lines) {
    const begun = Date.now();
    const sound = await makeSound({ packId, path, speaker, text }, isWanted);
    if (!sound) return null;
    took.push((Date.now() - begun) / 1000);
    if (took.length > 1) plays += sound.seconds;
  }
  const [first, ...rest] = took;
  return { first, perSecond: rest.reduce((sum, one) => sum + one, 0) / plays };
}
