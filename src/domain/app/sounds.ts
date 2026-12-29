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
  /** The case of a game clicks open, and shut. `caseSounds` has the two others the player can pick. */
  unlatch: 3,
  latch: 3,
  unlatchPlain: 3,
  latchPlain: 3,
  unlatchDeep: 3,
  latchDeep: 3,
  /** What was written is saved. */
  file: 2,
  /** A to-do is ticked. */
  tick: 3,
};
export type SoundKind = keyof typeof soundCounts;

/**
 * What a case sounds like. The numbers say how many ms after the start of a recording its click comes, so
 * measure them again for a new one. Opening has two clicks in the owner's recordings: the lid gives, and
 * 300 ms later it opens.
 */
export const caseSounds = {
  soft: { name: 'Soft', opens: 'unlatch', shuts: 'latch', clickIn: { opens: 353, shuts: 118 } },
  plain: { name: 'Crisp', opens: 'unlatchPlain', shuts: 'latchPlain', clickIn: { opens: 346, shuts: 101 } },
  deep: { name: 'Deep', opens: 'unlatchDeep', shuts: 'latchDeep', clickIn: { opens: 65, shuts: 70 } },
} as const satisfies Record<
  string,
  { name: string; opens: SoundKind; shuts: SoundKind; clickIn: { opens: number; shuts: number } }
>;
export type CaseSound = keyof typeof caseSounds;

export const toCaseSound = (saved: string | null): CaseSound =>
  saved !== null && Object.hasOwn(caseSounds, saved) ? (saved as CaseSound) : 'soft';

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
