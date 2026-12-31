/**
 * Markdown the way Obsidian reads it, one line at a time. The journal keeps what was typed, signs
 * and all. This only says which letters are signs, and how the rest looks.
 */

/** How letters look. A sign, such as the stars around bold words, is one that a page leaves out. */
export type Style = {
  sign?: true;
  bold?: true;
  italic?: true;
  strike?: true;
  code?: true;
  marked?: true;
  /** The name of a note, character or place in this game. */
  link?: string;
  /** An address on the web. */
  url?: string;
};

/** Letters next to each other that look the same. `from` and `to` count from the start of the text. */
export type Run = { from: number; to: number; style: Style };

export type LineKind =
  | 'text'
  | 'heading'
  | 'task'
  | 'bullet'
  | 'number'
  | 'quote'
  | 'code'
  /** The line that starts or ends a block of code. */
  | 'fence'
  | 'rule';

export type MarkdownLine = {
  kind: LineKind;
  from: number;
  /** Without the line break. */
  to: number;
  /** 1 to 6 for a heading, and how far a list is moved in, from 0. */
  level: number;
  done: boolean;
  /** Where the words start, after the signs in front of them. */
  words: number;
  runs: Run[];
};

const heading = /^(#{1,6})[ \t]+(?=\S)/;
const task = /^([ \t]*)[-*+][ \t]+\[([ xX])\](?:[ \t]+|$)/;
const bullet = /^([ \t]*)[-*+][ \t]+(?=\S)/;
const number = /^([ \t]*)\d{1,9}[.)][ \t]+(?=\S)/;
const quote = /^(?:>[ \t]?)+/;
const fence = /^[ \t]*(```|~~~)/;
const rule = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;

/** Two spaces or a tab for each step, which is what the app and Obsidian write. */
const depthOf = (space: string) =>
  Math.min(5, Math.floor([...space].reduce((width, letter) => width + (letter === '\t' ? 2 : 1), 0) / 2));

const isSpace = (letter: string | undefined) => letter === undefined || /\s/.test(letter);
const isWord = (letter: string | undefined) => letter !== undefined && /[\p{L}\p{N}]/u.test(letter);

const wikiLink = /!?\[\[([^[\]|\n]+)(?:\|([^[\]\n]+))?\]\]/y;
const webLink = /\[([^[\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)/y;
const address = /https?:\/\/[^\s<>]+/y;
const escapable = /[!-/:-@[-`{-~]/;
/** The only letters that can mean something. All others are passed over at once, for long notes. */
const special = /[\\`[!*_~=]|https?:/g;

/** Longest first, so three stars are bold and italic and not a star and bold. */
const pairs: [string, Style][] = [
  ['***', { bold: true, italic: true }],
  ['___', { bold: true, italic: true }],
  ['**', { bold: true }],
  ['__', { bold: true }],
  ['~~', { strike: true }],
  ['==', { marked: true }],
  ['*', { italic: true }],
  ['_', { italic: true }],
];

const matchAt = (pattern: RegExp, text: string, at: number) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};

/** The address itself, without what comes after it in the sentence. */
const webAddress = (found: string) => {
  // The full stop belongs to the sentence, and so does a bracket that was opened before it.
  let url = found.replace(/[.,;:!?'"”’*_~]+$/, '');
  if (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1);
  return url;
};

/** Where code or a link that starts here ends, because no sign inside it counts. */
function skipFrom(text: string, at: number): number | null {
  if (text[at] === '\\') return at + 2;
  if (text[at] === '`') return codeAt(text, at)?.end ?? null;
  if (text[at] === '[' || text[at] === '!') {
    const link = matchAt(wikiLink, text, at) ?? matchAt(webLink, text, at);
    return link && at + link[0].length;
  }
  if (text[at] === 'h') {
    const found = matchAt(address, text, at);
    return found && at + webAddress(found[0]).length;
  }
  return null;
}

/**
 * Finds where code between backticks ends, or null when it never does. It ends with as many backticks as it
 * began with.
 */
function codeAt(text: string, at: number) {
  let size = 1;
  while (text[at + size] === '`') size++;
  const sign = '`'.repeat(size);
  for (let end = text.indexOf(sign, at + size); end >= 0; end = text.indexOf(sign, end + 1)) {
    // Exactly as many, or it is part of a longer one.
    if (text[end + size] !== '`' && text[end - 1] !== '`') return { size, end: end + size };
    while (text[end + 1] === '`') end++;
  }
  return null;
}

/** Where the second half of a pair is, such as the last two stars around bold words. */
function closing(text: string, sign: string, from: number, to: number): number | null {
  const letter = sign[0];
  for (let at = from; at < to;) {
    if (text[at] !== letter) {
      at = Math.max(at + 1, skipFrom(text, at) ?? 0);
      continue;
    }
    let size = 1;
    while (at + size < to && text[at + size] === letter) size++;
    const fits = sign.length === 1 ? size !== 2 : size >= sign.length;
    const end = at + size - sign.length;
    const isEnd = !isSpace(text[at - 1]) && (letter !== '_' || !isWord(text[at + size]));
    if (fits && isEnd && end > from) return end;
    at += size;
  }
  return null;
}

/** Reads the words of one line, from `at` to `to`. */
function readRuns(text: string, at: number, to: number, style: Style, add: (run: Run) => void) {
  // `plain` is where the text that nobody has claimed yet begins. Each find first hands over what came
  // before it.
  let plain = at;
  /** Signs with no second half further on. Without this a long row of stars would be read again and again. */
  const open = new Set<string>();
  const put = (from: number, end: number, more: Style = {}) => {
    if (end > from) add({ from, to: end, style: { ...style, ...more } });
  };
  const upTo = (from: number) => {
    put(plain, from);
  };
  while (at < to) {
    special.lastIndex = at;
    at = special.exec(text)?.index ?? to;
    if (at >= to) break;
    const letter = text[at];
    // A backslash says that the next sign is meant as a sign.
    if (letter === '\\' && at + 1 < to && escapable.test(text[at + 1])) {
      upTo(at);
      put(at, at + 1, { sign: true });
      plain = at + 1;
      at += 2;
      continue;
    }
    // Code. Nothing inside it means anything.
    if (letter === '`') {
      const code = codeAt(text, at);
      if (code && code.end <= to) {
        upTo(at);
        put(at, at + code.size, { sign: true });
        put(at + code.size, code.end - code.size, { code: true });
        put(code.end - code.size, code.end, { sign: true });
        plain = at = code.end;
        continue;
      }
      while (text[at] === '`') at++;
      continue;
    }
    // A link to a note, `[[Name]]`, or to a page, `[words](address)`.
    if (letter === '[' || (letter === '!' && text[at + 1] === '[')) {
      const wiki = matchAt(wikiLink, text, at);
      const web = wiki ? null : matchAt(webLink, text, at);
      const found = wiki ?? web;
      if (found && at + found[0].length <= to) {
        const end = at + found[0].length;
        const words = wiki ? (wiki[2] ?? wiki[1]) : found[1];
        // The words are the last part of a link to a note, and the first of one to a page.
        const from = wiki ? end - 2 - words.length : at + 1;
        const about: Style = wiki ? { link: linkName(wiki[1]) } : { url: found[2] };
        upTo(at);
        put(at, from, { sign: true });
        put(from, from + words.length, about);
        put(from + words.length, end, { sign: true });
        plain = at = end;
        continue;
      }
    }
    // An address that is simply written there.
    if (letter === 'h' && !isWord(text[at - 1])) {
      const found = matchAt(address, text, at);
      const url = found && webAddress(found[0]);
      if (url && url.length > 8 && at + url.length <= to) {
        upTo(at);
        put(at, at + url.length, { url });
        plain = at = at + url.length;
        continue;
      }
    }
    // Bold, italic and the others, which have a sign on both sides. What is between them is read again by
    // this same function, so bold can be inside italic.
    const pair = pairs.find(([sign]) => text.startsWith(sign, at));
    if (pair) {
      const [sign, more] = pair;
      const inside = at + sign.length;
      const canOpen = inside < to && !isSpace(text[inside]) && (letter !== '_' || !isWord(text[at - 1]));
      const end = canOpen && !open.has(sign) ? closing(text, sign, inside, to) : null;
      if (end !== null) {
        upTo(at);
        put(at, inside, { sign: true });
        readRuns(text, inside, end, { ...style, ...more }, add);
        put(end, end + sign.length, { sign: true });
        plain = at = end + sign.length;
        continue;
      }
      if (canOpen) open.add(sign);
      while (at < to && text[at] === letter) at++;
      continue;
    }
    at++;
  }
  put(plain, to);
}

/** `[[Castle#Gate]]` is about Castle. */
const linkName = (written: string) => written.replace(/[#^].*$/, '').trim() || written.trim();

/** Reads a text. Together the lines hold every letter of it, except the line breaks. */
export function readMarkdown(text: string): MarkdownLine[] {
  const lines: MarkdownLine[] = [];
  let block: string | null = null;
  let from = 0;
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    const to = from + line.length;
    /** Adds one line, cut into runs that look the same. */
    const add = (kind: LineKind, words = from, more: Partial<MarkdownLine> = {}) => {
      const runs: Run[] = [];
      // A number says something, so it stays. A row of dashes has no words at all.
      if (words > from) {
        const isSign = kind !== 'number';
        runs.push({ from, to: words, style: isSign ? { sign: true } : {} });
      }
      if (kind === 'code') {
        if (to > from) runs.push({ from, to, style: { code: true } });
      } else readRuns(text, words, to, {}, (run) => runs.push(run));
      lines.push({
        kind,
        from,
        to,
        level: 0,
        done: false,
        words,
        runs,
        ...more,
      });
    };
    const edge = fence.exec(line)?.[1];
    if (edge && (block === null || block === edge)) {
      block = block === null ? edge : null;
      add('fence', to);
    } else if (block !== null) {
      add('code');
    } else {
      const head = heading.exec(line);
      const box = task.exec(line);
      const dot = bullet.exec(line);
      const count = number.exec(line);
      const said = quote.exec(line);
      if (head) add('heading', from + head[0].length, { level: head[1].length });
      else if (box)
        add('task', from + box[0].length, {
          level: depthOf(box[1]),
          done: box[2].toLowerCase() === 'x',
        });
      else if (rule.test(line)) add('rule', to);
      else if (dot) add('bullet', from + dot[0].length, { level: depthOf(dot[1]) });
      else if (count) add('number', from + count[0].length, { level: depthOf(count[1]) });
      else if (said) add('quote', from + said[0].length);
      else add('text');
    }
    from += raw.length + 1;
  }
  return lines;
}

/** True when no letter in it could be a sign, which is most of what players write. */
const isPlain = (text: string) => !/[*_~=`#[\]>\\\-+]/.test(text);

/** Stands in front of a line that is ticked, where there is no box to show it. */
export const doneMark = '☑ ';

/** The letters of a text without its signs, between two spots in it. */
export function wordsBetween(text: string, lines: MarkdownLine[], from = 0, to = text.length): string {
  let words = '';
  let at = from;
  for (const line of lines) {
    if (line.to < from) continue;
    if (line.from >= to) break;
    // The line break before it.
    if (line.from > at) words += text.slice(at, line.from);
    if (line.done && line.from >= from) words += doneMark;
    for (const run of line.runs) {
      if (!run.style.sign && run.to > from && run.from < to) {
        words += text.slice(Math.max(from, run.from), Math.min(to, run.to));
      }
    }
    at = Math.max(at, line.to);
  }
  return at < to ? words + text.slice(at, to) : words;
}

/** The player's words without the signs, for lists, search and the voice. */
export function toWords(text: string): string {
  return isPlain(text) ? text : wordsBetween(text, readMarkdown(text));
}

/** The first line with words in it, which is what a note is called. */
export function titleOf(text: string): string {
  const lines = toWords(text).split('\n');
  const first = lines.find((line) => line.trim())?.trim() ?? '';
  return first.startsWith(doneMark) ? first.slice(doneMark.length) : first;
}

/** Compares names the way Obsidian does. "The Mill" and "the mill" are the same note. */
export const sameName = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

/** The names a text links to, each one once. */
export function linksIn(text: string): string[] {
  if (!text.includes('[[')) return [];
  const names = new Map<string, string>();
  for (const { runs } of readMarkdown(text)) {
    for (const { style } of runs) if (style.link) names.set(sameName(style.link), style.link);
  }
  return [...names.values()];
}

const linkParts = /(!?)\[\[([^[\]|\n#^]+)([^[\]|\n]*)(?:\|([^[\]\n]+))?\]\]/g;

/** The text with each link written another way, or left alone where `write` gives null. */
export const rewriteLinks = (
  text: string,
  write: (name: string, label: string, part: string) => string | null,
): string =>
  text.includes('[[')
    ? text.replace(linkParts, (all, mark: string, name: string, part: string, label?: string) =>
        mark ? all : (write(name.trim(), (label ?? name).trim(), part) ?? all),
      )
    : text;

/** The text with every link to one name now going to another. What a link says instead of the name stays. */
export function renameLinks(text: string, before: string, after: string): string {
  const old = sameName(before);
  if (!text.includes('[[') || !canLinkTo(after)) return text;
  return text.replace(/(!?\[\[)([^[\]|\n#^]+)([^[\]|\n]*(?:\|[^[\]\n]+)?\]\])/g, (all, start, name, rest) =>
    sameName(name) === old ? `${start}${after.trim()}${rest}` : all,
  );
}

/** Obsidian has no way to write a link to a name with one of these in it. */
export const canLinkTo = (name: string) => name.trim() !== '' && !/[[\]|#^\n]/.test(name);

/** Ticks the box on the line that starts at `from`, or clears it. */
export function toggleTask(text: string, from: number): string {
  const end = text.indexOf('\n', from);
  const line = text.slice(from, end < 0 ? undefined : end);
  const box = task.exec(line);
  if (!box) return text;
  const at = from + line.indexOf('[') + 1;
  return `${text.slice(0, at)}${box[2] === ' ' ? 'x' : ' '}${text.slice(at + 1)}`;
}
