/**
 * Each kind has a few files that differ a little, so the same one is never heard twice in a row. The
 * owner has heard and picked all of them. One with none would stay silent.
 */
export const soundCounts = {
  /** Something is picked up. */
  lift: 3,
  /** The others move aside for it. */
  slide: 3,
  /** It is put down. */
  drop: 5,
  /** A game shows another side. */
  turn: 3,
  /** Something goes in the trash bin. */
  toss: 2,
  /** A box or shelf opens, or fills the page. */
  open: 3,
  shut: 3,
  /** A page slides in over another one. */
  page: 3,
  away: 3,
  /** The case of a game clicks open, and shut. The owner may record their own case for these later. */
  unlatch: 3,
  latch: 3,
  /** What was written is saved. */
  file: 2,
  /** A to-do is ticked. */
  tick: 3,
};
export type SoundKind = keyof typeof soundCounts;

/** Milliseconds before the same kind may be heard again. A finger can make a lot of room in a second. */
const rests: Partial<Record<SoundKind, number>> = { slide: 110 };
const usualRest = 50;

/** Says which file comes next, or null when it is too soon for one or there is none. */
export function soundPicker(random: () => number = Math.random) {
  const last = new Map<SoundKind, { at: number; index: number }>();
  return (kind: SoundKind, now: number): number | null => {
    const count = soundCounts[kind];
    if (count === 0) return null;
    const before = last.get(kind);
    // The phone's clock can be set back.
    if (before && Math.abs(now - before.at) < (rests[kind] ?? usualRest)) return null;
    const index = before
      ? (before.index + 1 + Math.floor(random() * (count - 1))) % count
      : Math.floor(random() * count);
    last.set(kind, { at: now, index });
    return index;
  };
}
