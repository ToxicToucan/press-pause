/**
 * Each kind has a few files that differ a little, so the same one is never heard twice in a row. A kind with
 * none stays silent until there is a sound for it that the owner has heard and likes.
 */
export const soundCounts = {
  /** Something is picked up. */
  lift: 0,
  /** The others move aside for it. */
  slide: 0,
  /** It is put down. */
  drop: 0,
  /** A game shows another side. */
  turn: 0,
  /** Something goes in the trash bin. */
  toss: 2,
  /** A box or shelf opens, or fills the page. */
  open: 0,
  shut: 0,
  /** A page slides in over another one. */
  page: 0,
  away: 0,
  /** What was written is saved. */
  file: 0,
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
