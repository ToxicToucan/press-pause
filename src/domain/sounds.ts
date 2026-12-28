/** Each kind has a few recordings that differ a little, so the same one is never heard twice in a row. */
export const soundCounts = {
  /** Something is picked up. */
  lift: 3,
  /** The others move aside for it. */
  slide: 4,
  /** It is put down. */
  drop: 3,
  /** A game shows another side. */
  turn: 3,
  /** Something goes in the trash bin. */
  toss: 2,
  /** A box or shelf opens, or fills the page. */
  open: 3,
  shut: 3,
  /** A page slides in over another one. */
  page: 2,
  away: 2,
  /** What was written is saved. */
  file: 3,
  /** A to-do is ticked. */
  tick: 3,
};
export type SoundKind = keyof typeof soundCounts;

/** Milliseconds before the same kind may be heard again. A finger can open many gaps in a second. */
const rests: Partial<Record<SoundKind, number>> = { slide: 110 };
const usualRest = 50;

/** Says which recording comes next, or null when it is too soon for one. */
export function soundPicker(random: () => number = Math.random) {
  const last = new Map<SoundKind, { at: number; index: number }>();
  return (kind: SoundKind, now: number): number | null => {
    const before = last.get(kind);
    // The phone's clock can be set back.
    if (before && Math.abs(now - before.at) < (rests[kind] ?? usualRest)) return null;
    const count = soundCounts[kind];
    const index = before
      ? (before.index + 1 + Math.floor(random() * (count - 1))) % count
      : Math.floor(random() * count);
    last.set(kind, { at: now, index });
    return index;
  };
}
