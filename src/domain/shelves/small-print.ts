/** What is printed small at the bottom of a box: a made-up age rating, a catalog number and warnings. */

/** A letter for the badge, and what it stands for. */
const ratings = [
  ['B', 'for backlog'],
  ['Z', 'for past bedtime'],
  ['1', 'for one more try'],
  ['P', 'for pausing'],
  ['N', 'for naps between'],
  ['S', 'for side quests'],
] as const;

const warnings = [
  ['Keep away from spoilers.', 'Store in a dry shelf.'],
  ['May contain an escort level.', 'Save early, save often.'],
  ['Blow gently. Or not at all.', 'It never helped.'],
  ['Actual size of box.', 'Actual size of fun varies.'],
  ['Do not fold, bend or rush.', 'Dishes can wait.'],
  ['No refunds on lost evenings.', 'Pause for meals.'],
] as const;

export type SmallPrint = {
  letter: string;
  rating: string;
  /** Like the number on the spine of a real one. */
  code: string;
  warning: readonly [string, string];
};

/** The same for the same game every time, and there for a game nothing is known about. */
export function smallPrintOf(title: string, system: string | null): SmallPrint {
  const seed = [...title].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 99_991, 7);
  const [letter, stands] = ratings[seed % ratings.length]!;
  const short = (system ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  return {
    letter,
    rating: `Rated ${letter} ${stands}`,
    code: ['PP', short.slice(0, 5), String(seed).padStart(5, '0')].filter(Boolean).join('-'),
    warning: warnings[Math.floor(seed / 7) % warnings.length]!,
  };
}
