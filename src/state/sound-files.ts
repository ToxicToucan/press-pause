import type { SoundKind } from '@/domain/sounds';

/** As many as `soundCounts` says. Made by scripts/sounds.py. */
export const soundFiles: Partial<Record<SoundKind, number[]>> = {
  toss: [require('@/assets/sounds/toss-1.wav'), require('@/assets/sounds/toss-2.wav')],
  tick: [
    require('@/assets/sounds/tick-1.wav'),
    require('@/assets/sounds/tick-2.wav'),
    require('@/assets/sounds/tick-3.wav'),
  ],
};
