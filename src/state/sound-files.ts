/** The list of sound files that ship with the app. */

import type { SoundKind } from '@/domain/app/sounds';

const opens = [
  require('@/assets/sounds/open-1.wav'),
  require('@/assets/sounds/open-2.wav'),
  require('@/assets/sounds/open-3.wav'),
];
const shuts = [
  require('@/assets/sounds/shut-1.wav'),
  require('@/assets/sounds/shut-2.wav'),
  require('@/assets/sounds/shut-3.wav'),
];

/** As many as `soundCounts` says. scripts/sounds.py made toss and tick, the owner recorded unlatch, latch and the Plain ones, and the rest are in THIRD-PARTY.md. */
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
  ],
  drop: [
    require('@/assets/sounds/drop-1.wav'),
    require('@/assets/sounds/drop-2.wav'),
    require('@/assets/sounds/drop-3.wav'),
    require('@/assets/sounds/drop-4.wav'),
    require('@/assets/sounds/drop-5.wav'),
  ],
  turn: [
    require('@/assets/sounds/turn-1.wav'),
    require('@/assets/sounds/turn-2.wav'),
    require('@/assets/sounds/turn-3.wav'),
  ],
  toss: [require('@/assets/sounds/toss-1.wav'), require('@/assets/sounds/toss-2.wav')],
  open: opens,
  shut: shuts,
  page: opens,
  away: shuts,
  unlatch: [
    require('@/assets/sounds/unlatch-1.wav'),
    require('@/assets/sounds/unlatch-2.wav'),
    require('@/assets/sounds/unlatch-3.wav'),
  ],
  latch: [
    require('@/assets/sounds/latch-1.wav'),
    require('@/assets/sounds/latch-2.wav'),
    require('@/assets/sounds/latch-3.wav'),
  ],
  unlatchPlain: [
    require('@/assets/sounds/unlatchPlain-1.wav'),
    require('@/assets/sounds/unlatchPlain-2.wav'),
    require('@/assets/sounds/unlatchPlain-3.wav'),
  ],
  latchPlain: [
    require('@/assets/sounds/latchPlain-1.wav'),
    require('@/assets/sounds/latchPlain-2.wav'),
    require('@/assets/sounds/latchPlain-3.wav'),
  ],
  unlatchDeep: [
    require('@/assets/sounds/unlatchDeep-1.wav'),
    require('@/assets/sounds/unlatchDeep-2.wav'),
    require('@/assets/sounds/unlatchDeep-3.wav'),
  ],
  latchDeep: [
    require('@/assets/sounds/latchDeep-1.wav'),
    require('@/assets/sounds/latchDeep-2.wav'),
    require('@/assets/sounds/latchDeep-3.wav'),
  ],
  file: [require('@/assets/sounds/file-1.wav'), require('@/assets/sounds/file-2.wav')],
  tick: [
    require('@/assets/sounds/tick-1.wav'),
    require('@/assets/sounds/tick-2.wav'),
    require('@/assets/sounds/tick-3.wav'),
  ],
};
