/** Turns a pasted list into steps. */

import type { StepDetails } from './entry';

/** What lists put in front of a line: "- ", "• ", "3. ", "[ ] " and the like. */
const marks = /^\s*(?:(?:[-*+•‣◦–—·]|\d{1,3}[.)])\s+)?(?:\[[ xX]?\]\s*|[☐☑✓✔]\s*)?/;
/** A whole guide would make a list nobody can use. */
export const mostPasted = 60;

/** A list from anywhere, such as a guide or a chat, with one step for each line that has words in it. */
export const stepsFrom = (pasted: string): StepDetails[] =>
  pasted
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((line) => line.replace(marks, '').trim())
    .filter(Boolean)
    .slice(0, mostPasted)
    .map((text) => ({ id: null, text, optional: false }));
