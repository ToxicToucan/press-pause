/**
 * What the browser and the Windows app use in place of voice-engine.ts. The Windows app has the voice Phonon,
 * in desktop/app/src/voice.rs. Nothing it reads leaves the PC.
 */

import { desktop } from '@/config/desktop';
import { toWav } from '@/domain/basics/wav';

import type { Line } from './voice-engine';

const soundRate = 24_000;

export const restVoice = async (): Promise<void> => {
  await desktop?.ask('voice_rest').catch(() => undefined);
};

/** The sound of one line, or null when nobody waits for it any more. The program makes one after another. */
let turn: Promise<unknown> = Promise.resolve();
/**
 * Makes the sound of one line, or null when nobody wants it any more. Only one is made at a time, because
 * each needs the whole processor.
 */
export function makeSound(
  { path, speaker, text }: Line,
  isWanted: () => boolean,
): Promise<{ wav: Uint8Array; seconds: number } | null> {
  const make = async () => {
    if (!desktop || !isWanted()) return null;
    // Making a sound can't look around by itself. So this asks ten times a second whether it is still
    // wanted.
    const look = setInterval(() => isWanted() || void desktop?.ask('voice_stop'), 100);
    try {
      const sound = await desktop.ask<ArrayBuffer>('voice_say', { pack: path, speaker, text });
      if (!isWanted()) return null;
      const samples = new Float32Array(sound);
      if (samples.length === 0) throw new Error('There was nothing to say.');
      return { wav: toWav([samples], soundRate), seconds: samples.length / soundRate };
    } finally {
      clearInterval(look);
    }
  };
  const mine = turn.then(make, make);
  turn = mine.catch(() => undefined);
  return mine;
}
