/** `play('tick')` and the like, for things that are handled. Quiet when the player turned sounds off. */

import { useEffect } from 'react';

import { soundPicker, type SoundKind } from '@/domain/app/sounds';

import { soundFiles } from './sound-files';
import { loadSounds, playSound } from './sound-player';

const all: number[] = [];
const firstOf = new Map<SoundKind, number>();
for (const [kind, files] of Object.entries(soundFiles)) {
  firstOf.set(kind as SoundKind, all.length);
  all.push(...files);
}

const now = { isOn: false, hushed: 0 };
let loading: Promise<void> | null = null;
const pick = soundPicker();

/**
 * A soft sound, such as a pencil when something is ticked. iOS plays none in silent mode or while the microphone listens, and
 * music from other apps goes on. Call it as often as something happens, never for each move of a finger.
 */
export function play(kind: SoundKind) {
  if (!now.isOn || now.hushed > 0) return;
  const first = firstOf.get(kind);
  const index = pick(kind, Date.now());
  if (first !== undefined && index !== null) playSound(first + index);
}

/** No sounds until the answer is called, so they never talk over Listen. */
export function hushSounds() {
  now.hushed += 1;
  return () => {
    now.hushed -= 1;
  };
}

/** Keeps the switch up to date. Used once, around the whole app. */
export function useSounds(isOn: boolean | undefined) {
  useEffect(() => {
    now.isOn = isOn ?? false;
    if (!isOn) return;
    // Without them the app is only quiet, so the next start tries again.
    loading ??= loadSounds(all).catch((error: unknown) => console.warn('No sounds:', error));
  }, [isOn]);
}
