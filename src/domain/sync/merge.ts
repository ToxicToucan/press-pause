/**
 * Puts together what two devices did to the same record. Knows nothing about games or tables: a
 * record here is a set of named values, and `base` is how it was when both devices last agreed.
 */

/** Only what isn't empty or the usual, so a value that is missing says "nothing special". */
export type Body = Record<string, string | number>;

/** How one kind of record is put together. */
export type MergeRules = {
  /** Values that only make sense side by side, such as x and y. They come from one device, never half and half. */
  together?: readonly (readonly string[])[];
  /** What the player wrote. When two devices wrote different words, the ones that lose are kept too. */
  words?: readonly string[];
  /** Words long enough to grow at the end, on both devices at once. */
  pages?: readonly string[];
  /** Work that can't be shown as words, such as a drawing. The other version becomes a record of its own. */
  twins?: readonly string[];
};

/** Words that lost, and in which part of the record they stood. */
export type LostWords = { part: string; value: string | number };

export type Merged = {
  /** What the record is from now on. Null when it was deleted for good. */
  body: Body | null;
  lost: LostWords[];
  /** The other version of something that can't be put together. */
  twin: Body | null;
};

/** Three versions of one record. Null is one that isn't there. */
export type Versions = { base: Body | null; mine: Body | null; theirs: Body | null };

const isSame = (one: Body, other: Body, names: readonly string[]) =>
  names.every((name) => one[name] === other[name]);

const namesOf = (...bodies: (Body | null)[]) => [
  ...new Set(bodies.flatMap((body) => (body ? Object.keys(body) : []))),
];

/** Whether two versions say the same, whatever order their values are in. */
export function isSameBody(one: Body | null, other: Body | null): boolean {
  if (!one || !other) return one === other;
  return isSame(one, other, namesOf(one, other));
}

/** What is only in one of them can't be found again in the other. */
const isIn = (value: string | number, other: string | number | undefined) =>
  value === other || (typeof value === 'string' && String(other ?? '').includes(value.trim()));

/** Both went on writing at the end of the same page. Null when it was anything else. */
function bothEnds(base: unknown, first: unknown, second: unknown): string | null {
  if (typeof first !== 'string' || typeof second !== 'string') return null;
  const start = typeof base === 'string' ? base.trimEnd() : '';
  if (!start || !first.startsWith(start) || !second.startsWith(start)) return null;
  const more = second
    .slice(start.length)
    .replace(/^\s*\n/, '')
    .trimEnd();
  return more.trim() ? `${first.trimEnd()}\n\n${more.trimStart()}` : first;
}

/** What one side wrote since `base`, for a record that the other side deleted for good. */
function wordsSince(base: Body | null, side: Body, words: readonly string[]): LostWords[] {
  return words
    .filter((part) => side[part] !== undefined && side[part] !== base?.[part])
    .map((part) => ({ part, value: side[part] }));
}

const savedAt = (body: Body) => String(body.updated_at ?? '');

/** One device has the record and the other hasn't: `left` is the version that is left. */
function mergeWithGone(
  base: Body | null,
  left: Body,
  words: readonly string[],
  twins: readonly string[],
): Merged {
  // Nobody deleted it: one side has just never seen it.
  if (!base) return { body: left, lost: [], twin: null };
  // A drawing can't be kept as words, so the record stays.
  if (wordsSince(base, left, twins).length > 0) return { body: left, lost: [], twin: null };
  return { body: null, lost: wordsSince(base, left, words), twin: null };
}

/**
 * What only one device changed is taken from there. Where both changed the same thing, the one that
 * was saved last wins, and words that lose are given back so they can be kept. Someone who deletes a
 * record for good means it, but moving one to Deleted never wins from new words.
 */
export function mergeRecord(
  { base, mine, theirs }: Versions,
  { together = [], words = [], pages = [], twins = [] }: MergeRules,
  theirsFirst = false,
): Merged {
  const merged = (body: Body | null): Merged => ({ body, lost: [], twin: null });
  if (isSameBody(mine, theirs) || isSameBody(mine, base)) return merged(theirs);
  if (isSameBody(theirs, base)) return merged(mine);
  if (!mine || !theirs) return mergeWithGone(base, (mine ?? theirs)!, words, twins);

  const was = base ?? {};
  const mineIsNewer = !theirsFirst && savedAt(mine) > savedAt(theirs);
  const [winner, loser] = mineIsNewer ? [mine, theirs] : [theirs, mine];
  const body: Body = {};
  const lost: LostWords[] = [];
  let twin: Body | null = null;
  const take = (from: Body, names: readonly string[]) => {
    for (const name of names) if (from[name] !== undefined) body[name] = from[name];
  };

  const all = namesOf(was, mine, theirs);
  const grouped = new Set(together.flat());
  const groups = [...together, ...all.filter((name) => !grouped.has(name)).map((name) => [name])];
  for (const names of groups) {
    if (isSame(mine, theirs, names) || isSame(mine, was, names)) take(theirs, names);
    else if (isSame(theirs, was, names)) take(mine, names);
    else {
      take(winner, names);
      if (names.some((name) => twins.includes(name) && loser[name] !== undefined)) twin = loser;
      for (const part of names) {
        if (!words.includes(part) || loser[part] === undefined || isIn(loser[part], winner[part])) continue;
        const both = pages.includes(part) ? bothEnds(was[part], winner[part], loser[part]) : null;
        if (both) body[part] = both;
        else if (loser[part] !== was[part]) lost.push({ part, value: loser[part] });
      }
    }
  }
  const newest = [savedAt(mine), savedAt(theirs)].sort().at(-1);
  if (newest) body.updated_at = newest;

  const wrote = (side: Body) => wordsSince(base, side, words).length > 0;
  const isNewlyDeleted = (side: Body) => side.deleted_at !== undefined && was.deleted_at === undefined;
  /** `one` was moved to Deleted while the player went on writing in `other`. */
  const isStillWanted = (one: Body, other: Body) =>
    isNewlyDeleted(one) && !isNewlyDeleted(other) && wrote(other);
  if (isStillWanted(mine, theirs) || isStillWanted(theirs, mine)) delete body.deleted_at;
  return { body, lost, twin };
}
