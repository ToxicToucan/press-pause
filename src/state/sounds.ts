import { useEffect } from 'react';

import { soundPicker, type SoundKind } from '@/domain/sounds';

import { soundFiles } from './sound-files';
import { loadSounds, playSound } from './sound-player';

const kinds = Object.keys(soundFiles) as SoundKind[];
const all = kinds.flatMap((kind) => soundFiles[kind]);
const firstOf = Object.fromEntries(
  kinds.map((kind, at) => [kind, kinds.slice(0, at).reduce((sum, one) => sum + soundFiles[one].length, 0)]),
) as Record<SoundKind, number>;

const now = { isOn: false, hushed: 0 };
let loading: Promise<void> | null = null;
const pick = soundPicker();

/**
 * A soft sound, such as a rustle. iOS plays none in silent mode or while the microphone listens, and
 * music from other apps goes on. Call it as often as something happens, never for each move of a finger.
 */
export function play(kind: SoundKind) {
  if (!now.isOn || now.hushed > 0) return;
  const index = pick(kind, Date.now());
  if (index !== null) playSound(firstOf[kind] + index);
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
