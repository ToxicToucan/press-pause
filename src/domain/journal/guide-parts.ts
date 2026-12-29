/** Turns the words of a guide's page into parts, and the parts a player picks into notes and to-dos. */

import { mostPasted } from './step-list';

/** One line of the page. `plain` is a text from the days of typewriters, with all its lines in it. */
export type PageLine = { as: 'head' | 'step' | 'words' | 'plain'; text: string };

/** A heading and what is under it. */
export type GuidePart = { title: string; lines: { text: string; isStep: boolean }[] };

/** What becomes of a part: nothing, one note, one to-do with steps, or a to-do for each line. */
export type PartUse = 'none' | 'note' | 'steps' | 'each';
/** `off` has the lines that stay out, by their number. */
export type PartChoice = { use: PartUse; off: number[] };
export const noChoice: PartChoice = { use: 'none', off: [] };

export type FromGuide = { kind: 'note' | 'todo'; text: string; steps: string[] };

/** Room for a very long guide, and an end for a page that never stops. */
export const mostLines = 4000;
const longestLine = 60_000;
const kinds = ['head', 'step', 'words', 'plain'];
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Checks what the page said, because a page can say anything. Null when it isn't lines at all. */
export function toPageLines(said: unknown): PageLine[] | null {
  if (!Array.isArray(said)) return null;
  return said.slice(0, mostLines).flatMap((one) => {
    if (!one || typeof one !== 'object') return [];
    const { as, text } = one as Partial<PageLine>;
    if (typeof text !== 'string' || !text.trim() || !as || !kinds.includes(as)) return [];
    return [{ as, text: text.slice(0, longestLine) }];
  });
}

/** A row of signs that such texts draw around a heading. */
const rule = /^[\s=\-*~_#|+.:<>/\\]*[=\-*~_#|+]{3}[\s=\-*~_#|+.:<>/\\]*$/;
const bullet = /^\s*(?:[-*+•o]|\d{1,3}[.)])\s+/;

/** The blocks of a plain text: headings between rows of signs or in capitals, lists, and paragraphs. */
function linesOfPlain(text: string): PageLine[] {
  return text.split(/\n\s*\n/).flatMap((block): PageLine[] => {
    const rows = block.split('\n').filter((row) => row.trim());
    // A frame has signs at its sides too.
    const words = rows
      .filter((row) => !rule.test(row))
      .map((row) => tidy(row.replace(/^[\s|#*=]+(?=\w)|[|#*=]+\s*$/g, '')))
      .filter((row) => /[\p{L}\p{N}]/u.test(row));
    if (words.length === 0) return [];
    const isShort = words.length <= 2 && words.every((row) => row.length <= 60);
    const isLoud = words.length === 1 && /\p{Lu}{3}/u.test(words[0]) && !/\p{Ll}/u.test(words[0]);
    if (isShort && (words.length < rows.length || isLoud)) return [{ as: 'head', text: words.join(' ') }];
    if (!rows.some((row) => bullet.test(row))) return [{ as: 'words', text: words.join(' ') }];
    const found: PageLine[] = [];
    for (const row of rows.filter((one) => !rule.test(one))) {
      if (bullet.test(row)) found.push({ as: 'step', text: tidy(row.replace(bullet, '')) });
      else if (found.length > 0) found[found.length - 1].text += ` ${tidy(row)}`;
      else found.push({ as: 'words', text: tidy(row) });
    }
    return found;
  });
}

/** The parts of a page, in order. What stands before the first heading goes under the name of the guide. */
export function partsOf(lines: PageLine[], name: string): GuidePart[] {
  const parts: GuidePart[] = [{ title: name, lines: [] }];
  for (const line of lines.flatMap((one) => (one.as === 'plain' ? linesOfPlain(one.text) : [one]))) {
    const text = tidy(line.text);
    if (!text) continue;
    if (line.as === 'head') parts.push({ title: text.slice(0, 200), lines: [] });
    else parts[parts.length - 1].lines.push({ text, isStep: line.as === 'step' });
  }
  return parts.filter((part) => part.lines.length > 0);
}

/** Room in one step. */
const longestStep = 500;
/** A long paragraph in pieces that fit a step, cut between sentences where it can be. */
export function inSteps(text: string): string[] {
  const steps: string[] = [];
  let rest = text;
  while (rest.length > longestStep) {
    const start = rest.slice(0, longestStep);
    const end = Math.max(...['. ', '! ', '? '].map((sign) => start.lastIndexOf(sign) + 1));
    const at = end > 0 ? end : start.lastIndexOf(' ') > 0 ? start.lastIndexOf(' ') : longestStep;
    steps.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return rest ? [...steps, rest] : steps;
}

/** Room in one note, with some left for its title and where it is from. */
const longestNote = 48_000;

/** What the player's choices make, in the order of the page. `from` goes under each note. */
export function makeOf(parts: GuidePart[], choices: Record<number, PartChoice>, from: string): FromGuide[] {
  return parts.flatMap((part, index): FromGuide[] => {
    const { use, off } = choices[index] ?? noChoice;
    const lines = part.lines.filter((_, at) => !off.includes(at));
    if (use === 'none' || lines.length === 0) return [];
    if (use === 'each') {
      return lines.map(({ text }) => ({ kind: 'todo', text: text.slice(0, 2000), steps: [] }));
    }
    if (use === 'steps') {
      const steps = lines.flatMap(({ text }) => inSteps(text));
      const count = Math.ceil(steps.length / mostPasted);
      return Array.from({ length: count }, (_, at) => ({
        kind: 'todo',
        text: count === 1 ? part.title : `${part.title}, ${at + 1} of ${count}`,
        steps: steps.slice(at * mostPasted, (at + 1) * mostPasted),
      }));
    }
    const words = lines.map(({ text, isStep }) => (isStep ? `- ${text}` : text));
    const body = words.reduce(
      (all, line, at) =>
        // A list stays together, and everything else gets an empty line.
        `${all}${at > 0 && lines[at].isStep && lines[at - 1].isStep ? '\n' : '\n\n'}${line}`,
      '',
    );
    return [
      { kind: 'note', text: `${part.title}${body.slice(0, longestNote)}\n\n${from}`.trim(), steps: [] },
    ];
  });
}

/** What the button says, such as "Add 2 notes and 1 to-do". Null when nothing is picked. */
export function describeMade(made: FromGuide[]): string | null {
  const say = (count: number, one: string) => count > 0 && `${count} ${one}${count === 1 ? '' : 's'}`;
  const notes = made.filter(({ kind }) => kind === 'note').length;
  const words = [say(notes, 'note'), say(made.length - notes, 'to-do')].filter(Boolean).join(' and ');
  return words || null;
}
