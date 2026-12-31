/**
 * What happens to text and cursor when a button over the keys is tapped, or Return is pressed in a
 * list.
 */

import { canLinkTo, readMarkdown } from './markdown';

/** What the buttons over the keys do. */
export type EditAction = 'heading' | 'bold' | 'task' | 'bullet' | 'link';

export type Selection = { start: number; end: number };

/** Letters `from` to `to` give way to `text`, and then `selection` is selected. */
export type Edit = {
  from: number;
  to: number;
  text: string;
  selection: Selection;
};

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (text: string, at: number) => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end;
};

/** Changes the start of each selected line. */
function editLines(text: string, { start, end }: Selection, change: (line: string) => string): Edit {
  const from = lineStart(text, start);
  // A selection that stops at the start of a line doesn't take that line along.
  const to = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
  const before = text.slice(from, to).split('\n');
  const many = before.length > 1;
  const after = before.map((line) => (many && !line.trim() ? line : change(line)));
  const next = after.join('\n');
  // What was added is at the start of a line, so the cursor stays as far from the end of its line.
  const move = after[0].length - before[0].length;
  const at = Math.max(from, start + move);
  return {
    from,
    to,
    text: next,
    selection: many ? { start: from, end: from + next.length } : { start: at, end: Math.max(at, end + move) },
  };
}

const listStart = /^([ \t]*)(?:[-*+][ \t]+(?:\[[ xX]\](?:[ \t]+|$))?|\d{1,9}[.)][ \t]+)?/;

/** Makes a line a heading, or the next kind of one. */
const setHeading = (line: string) => {
  const level = /^(#{1,6})[ \t]+/.exec(line);
  const words = level ? line.slice(level[0].length) : line;
  // Around in a circle: a large one, a smaller one, and plain words again.
  if (!level) return `# ${words}`;
  return level[1].length === 1 ? `## ${words}` : words;
};

function setList(line: string, sign: string, isOne: RegExp): string {
  const [start, space] = listStart.exec(line)!;
  const words = line.slice(start.length);
  return isOne.test(line) ? `${space}${words}` : `${space}${sign}${words}`;
}

const isTask = /^[ \t]*[-*+][ \t]+\[[ xX]\](?:[ \t]|$)/;
const isBullet = /^[ \t]*[-*+][ \t]+(?!\[[ xX]\](?:[ \t]|$))/;

/** Puts signs such as ** around what is selected, or takes them off again. */
function around(text: string, { start, end }: Selection, open: string, close: string): Edit {
  const picked = text.slice(start, end);
  // The same button again, after typing the words, goes on behind them.
  const line = text.slice(lineStart(text, start), start);
  const isInside =
    open === close ? line.split(open).length % 2 === 0 : line.lastIndexOf(open) > line.lastIndexOf(close);
  if (!picked && isInside && !line.endsWith(open) && text.startsWith(close, start)) {
    const at = start + close.length;
    return { from: at, to: at, text: '', selection: { start: at, end: at } };
  }
  const outside = text.slice(start - open.length, start) === open && text.startsWith(close, end);
  if (outside) {
    const from = start - open.length;
    const selection = { start: from, end: from + picked.length };
    return { from, to: end + close.length, text: picked, selection };
  }
  // Signs right next to a space do nothing, so spaces at the ends stay outside.
  const space = picked.length - picked.trimStart().length;
  const words = picked.trim();
  const from = start + (words ? space : 0);
  const at = from + open.length;
  return {
    from,
    to: from + words.length,
    text: `${open}${words}${close}`,
    selection: { start: at, end: at + words.length },
  };
}

/** Whether the keyboard shows capitals for the next letter, with these words before it. */
export function startsSentence(before: string): boolean {
  return /(^|\n|[.!?]\s)\s*$/.test(before);
}

/** What a button above the keyboard does to the text, and where the cursor is afterwards. */
export function applyAction(text: string, selection: Selection, action: EditAction): Edit {
  switch (action) {
    case 'heading':
      return editLines(text, selection, setHeading);
    case 'task':
      return editLines(text, selection, (line) => setList(line, '- [ ] ', isTask));
    case 'bullet':
      return editLines(text, selection, (line) => setList(line, '- ', isBullet));
    case 'bold':
      return around(text, selection, '**', '**');
    case 'link':
      return around(text, selection, '[[', ']]');
  }
}

/** The link the cursor is in, while its name is typed. Null outside one. */
export function linkBeingTyped(
  text: string,
  { start, end }: Selection,
): { from: number; to: number; typed: string } | null {
  if (start !== end) return null;
  const line = text.slice(lineStart(text, start), start);
  const open = line.lastIndexOf('[[');
  if (open < 0) return null;
  const typed = line.slice(open + 2);
  if (/[[\]|]/.test(typed)) return null;
  const after = text.slice(start, lineEnd(text, start));
  // The rest of the name, when the cursor is in the middle of a finished link.
  const rest = /^[^[\]|]*(?=\]\])/.exec(after)?.[0] ?? '';
  const isClosed = after.startsWith(']]', rest.length);
  return {
    from: start - typed.length - 2,
    to: start + (isClosed ? rest.length + 2 : 0),
    typed: typed.trim(),
  };
}

export function finishLink({ from, to }: { from: number; to: number }, name: string): Edit {
  const text = canLinkTo(name) ? `[[${name.trim()}]]` : name;
  const at = from + text.length;
  return { from, to, text, selection: { start: at, end: at } };
}

/** Signs that end something and have nothing after them, as in `**bold|**`. */
const closers = /^(?:\*{1,3}|_{1,3}|~~|==|`|\]\])+$/;

/** Past the signs that only close what the cursor is in, or a new line would tear a pair apart. */
function pastClosers(text: string, at: number): number {
  const rest = text.slice(at, lineEnd(text, at));
  if (!closers.test(rest)) return at;
  const isOpen = text.slice(lineStart(text, at), at).includes(rest[0] === ']' ? '[[' : rest[0]);
  return isOpen ? at + rest.length : at;
}

/**
 * What Enter does: in a list the next line starts like this one, and an empty one ends the list. Null
 * where Enter is only a new line. iPhone does this itself, in modules/note-editor.
 */
export function pressEnter(text: string, cursor: number): Edit | null {
  const at = pastClosers(text, cursor);
  const from = lineStart(text, at);
  const line = text.slice(from, at);
  const sign = /^([ \t]*)(?:([-*+][ \t]+)(\[[ xX]\][ \t]+)?|(\d{1,9})([.)][ \t]+))/.exec(line);
  if (!sign) {
    if (at === cursor) return null;
    return { from: at, to: at, text: '\n', selection: { start: at + 1, end: at + 1 } };
  }
  if (sign[0] === line && at === lineEnd(text, at)) {
    return { from, to: at, text: '', selection: { start: from, end: from } };
  }
  const [, space, dash, box, count, dot] = sign;
  const next = `\n${space}${count ? `${Number(count) + 1}${dot}` : `${dash}${box ? '[ ] ' : ''}`}`;
  return {
    from: at,
    to: at,
    text: next,
    selection: { start: at + next.length, end: at + next.length },
  };
}

/** The smallest edit that turns one text into another, so the cursor and Undo keep their place. */
export function editBetween(before: string, after: string): Edit {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const to = after.length - end;
  return {
    from: start,
    to: before.length - end,
    text: after.slice(start, to),
    selection: { start: to, end: to },
  };
}

export const applyEdit = (text: string, edit: Edit) =>
  text.slice(0, edit.from) + edit.text + text.slice(edit.to);

/** What a stretch of letters looks like while typing. The numbers are the ones modules/note-editor knows. */
export const looks = {
  heading1: 1,
  heading2: 2,
  heading3: 3,
  bold: 4,
  italic: 5,
  strike: 6,
  code: 7,
  marked: 8,
  link: 9,
  /** Not there at all. */
  hidden: 10,
  /** A sign on the line with the cursor. */
  faded: 11,
  quote: 12,
  /** The sign in front, which is drawn as a box, a ticked box or a dot. */
  box: 13,
  ticked: 14,
  dot: 15,
  done: 16,
  rule: 17,
  list: 18,
} as const;

/** Longer texts are typed as they are, because reading all of it at every letter would be slow. */
const longestShown = 40_000;

/**
 * A space right before the closing signs undoes them in Markdown, and that happens after each word that is
 * typed in bold. So the words would flash, and the iPhone's keyboard would lose track of the next one. A
 * letter stands in for that space while the cursor is behind it.
 */
function withoutFlashing(text: string, selection: Selection | null): string {
  if (!selection || selection.start !== selection.end) return text;
  const at = selection.start;
  if (!/[ \t]/.test(text[at - 1] ?? '') || pastClosers(text, at) === at) return text;
  const line = text.slice(lineStart(text, at), at);
  if (listStart.exec(line)![0] === line) return text;
  return `${text.slice(0, at - 1)}x${text.slice(at)}`;
}

/**
 * How a text looks while it is typed: numbers in fours, for from, to, the look, and how far in a list is.
 * Signs show only on the lines that are selected, and never go away while someone is on them.
 */
export function looksOf(text: string, selection: Selection | null): number[] {
  if (text.length > longestShown) return [];
  const all: number[] = [];
  const add = (from: number, to: number, look: number, level = 0) => {
    if (to > from) all.push(from, to, look, level);
  };
  for (const { kind, from, to, words, level, done, runs } of readMarkdown(withoutFlashing(text, selection))) {
    const isHere = selection !== null && selection.start <= to && selection.end >= from;
    if (kind === 'heading') add(from, to, level === 1 ? 1 : level === 2 ? 2 : 3);
    if (kind === 'quote') add(from, to, looks.quote);
    if (kind === 'task' || kind === 'bullet' || kind === 'number') add(from, to, looks.list, level + 1);
    if (kind === 'task' && done) add(words, to, looks.done);
    if (kind === 'rule') add(from, to, isHere ? looks.faded : looks.rule);
    if (kind === 'fence') add(from, to, looks.faded);
    for (const { from: start, to: end, style } of runs) {
      if (style.bold) add(start, end, looks.bold);
      if (style.italic) add(start, end, looks.italic);
      if (style.strike) add(start, end, looks.strike);
      if (style.code) add(start, end, looks.code);
      if (style.marked) add(start, end, looks.marked);
      if (style.link || style.url) add(start, end, looks.link);
      if (!style.sign || kind === 'rule' || kind === 'fence') continue;
      const isFront = start === from && end === words;
      if (isHere) add(start, end, looks.faded);
      else if (isFront && kind === 'task') add(start, end, done ? looks.ticked : looks.box);
      else if (isFront && kind === 'bullet') add(start, end, looks.dot);
      else add(start, end, looks.hidden);
    }
  }
  return all;
}
