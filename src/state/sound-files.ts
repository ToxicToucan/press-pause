import type { SoundKind } from '@/domain/sounds';

/** Made by scripts/sounds.py. */
export const soundFiles: Record<SoundKind, number[]> = {
  lift: [
    require('@/assets/sounds/lift-1.wav'),
    require('@/assets/sounds/lift-2.wav'),
    require('@/assets/sounds/lift-3.wav'),
  ],
  slide: [
    require('@/assets/sounds/slide-1.wav'),
    require('@/assets/sounds/slide-2.wav'),
    require('@/assets/sounds/slide-3.wav'),
    require('@/assets/sounds/slide-4.wav'),
  ],
  drop: [
    require('@/assets/sounds/drop-1.wav'),
    require('@/assets/sounds/drop-2.wav'),
    require('@/assets/sounds/drop-3.wav'),
  ],
  turn: [
    require('@/assets/sounds/turn-1.wav'),
    require('@/assets/sounds/turn-2.wav'),
    require('@/assets/sounds/turn-3.wav'),
  ],
  toss: [require('@/assets/sounds/toss-1.wav'), require('@/assets/sounds/toss-2.wav')],
  open: [
    require('@/assets/sounds/open-1.wav'),
    require('@/assets/sounds/open-2.wav'),
    require('@/assets/sounds/open-3.wav'),
  ],
  shut: [
    require('@/assets/sounds/shut-1.wav'),
    require('@/assets/sounds/shut-2.wav'),
    require('@/assets/sounds/shut-3.wav'),
  ],
  page: [require('@/assets/sounds/page-1.wav'), require('@/assets/sounds/page-2.wav')],
  away: [require('@/assets/sounds/away-1.wav'), require('@/assets/sounds/away-2.wav')],
  file: [
    require('@/assets/sounds/file-1.wav'),
    require('@/assets/sounds/file-2.wav'),
    require('@/assets/sounds/file-3.wav'),
  ],
  tick: [
    require('@/assets/sounds/tick-1.wav'),
    require('@/assets/sounds/tick-2.wav'),
    require('@/assets/sounds/tick-3.wav'),
  ],
};
