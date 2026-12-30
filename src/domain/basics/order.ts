/**
 * How things are put in order. `localeCompare` looks up the rules of the language every time it is asked,
 * and sorting asks thousands of times, so times and IDs are compared as they are, and titles share one set
 * of rules.
 */

/** For times such as 2026-12-24T18:00:00.000Z, days and IDs, where only the letters count. */
export const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const rules = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** For titles: without capitals or accents, and Part 10 comes after Part 9. */
export const inTitleOrder = (a: string, b: string): number => rules.compare(a, b);
