/** One note as a file in Obsidian, which may be changed on both sides. */

import { canLinkTo, sameName } from '@/domain/writing/markdown';

/**
 * A page of the journal as a file that is written in on both sides. On top are the properties, then come the
 * player's own words, exactly as typed. What the app adds stands between two lines of its own, so words can
 * be written above and below it. Nothing here knows about games.
 */

/** The property that tells which page a file is, wherever the player moves it. */
export const idProperty = 'journal-id';

/** Obsidian hides lines like these while reading. */
const opening = '%% app: this part comes from the app, so write above or below it %%';
const closing = '%% app: end %%';
const isOpening = (line: string) => /^%% app: (?!end\b).*%%\s*$/.test(line);
const isClosing = (line: string) => /^%% app: end\b.*%%\s*$/.test(line);

export type FileParts = {
  /** With the lines around them, or empty. */
  properties: string;
  before: string;
  /** What the app wrote. */
  block: string;
  after: string;
};

/** Without empty lines around it. What the first line starts with stays, because spaces can mean code. */
export const tidy = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/^(?:[ \t]*\n)+/, '')
    .trimEnd();

const joined = (parts: string[], gap: string) => parts.filter(Boolean).join(gap);

/** Takes a file apart: the properties on top, the player's words, and the app's own part in between. */
export function readFile(file: string): FileParts {
  const text = file.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const front = /^---[ \t]*\n(?:[\s\S]*?\n)?---[ \t]*(?:\n|$)/.exec(text)?.[0] ?? '';
  const lines = text.slice(front.length).split('\n');
  const from = lines.findIndex(isOpening);
  // Without its last line nobody can tell where the app's part ends, so all of it counts.
  const to = from < 0 ? -1 : lines.findIndex((line, index) => index > from && isClosing(line));
  const end = to < 0 ? lines.length : to;
  const own = (some: string[]) => some.filter((line) => !isClosing(line)).join('\n');
  const words = (some: string[]) => tidy(own(some));
  if (from < 0) return { properties: front.trim(), before: words(lines), block: '', after: '' };
  return {
    properties: front.trim(),
    before: words(lines.slice(0, from)),
    block: words(lines.slice(from + 1, end)),
    after: words(lines.slice(end + 1)),
  };
}

export const writeFile = ({ properties, before, block, after }: FileParts): string =>
  `${joined([properties, before, block && `${opening}\n\n${block}\n\n${closing}`, after], '\n\n')}\n`;

/** The player's words in a file, from above and below what the app wrote. */
export const wordsOf = ({ before, after }: Pick<FileParts, 'before' | 'after'>) =>
  joined([before, after], '\n\n');

/**
 * What a part of the app says, however it is written. Obsidian changes the addresses of links by itself when
 * a file gets another name, and a box that was ticked there says nothing new.
 */
export const flat = (block: string) =>
  block
    .replace(/\[\[[^[\]|]*(?:\|([^[\]]*))?\]\]/g, (_, label?: string) => `[[${label ?? ''}]]`)
    .replace(/^(\s*- )\[[ x]\]/gim, '$1[ ]')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * A short mark of a text, to see later whether it is still the same. Quick enough for a whole journal at
 * once. It protects nothing, so it is no hash for that.
 */
export function markOf(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}.${(b >>> 0).toString(36)}.${(a >>> 0).toString(36)}`;
}

type Line = { key: string; lines: string[]; /** What stands on the line of the key. */ first: string };

/**
 * The properties on top of an Obsidian page, one entry for each name. Lines that don't start with a name
 * belong to the one before, such as the items of a list. They are kept as written, so what this app doesn't
 * know goes back unchanged.
 */
function linesOfProperties(properties: string): Line[] {
  const found: Line[] = [];
  for (const line of properties.split('\n').slice(1, -1)) {
    const key = /^(?:"([^"]+)"|'([^']+)'|([^\s#:'"-][^:]*?))\s*:(?:\s|$)/.exec(line);
    if (key) {
      const first = line.slice(key[0].length).trim();
      found.push({ key: key[1] ?? key[2] ?? key[3], lines: [line], first });
    } else found.at(-1)?.lines.push(line);
  }
  return found;
}

/** A value without the quotes that YAML puts around it. Double quotes use the same escapes as JSON. */
function plain(value: string): string {
  const text = value.trim();
  if (/^".*"$/s.test(text)) {
    try {
      return String(JSON.parse(text));
    } catch {
      return text.slice(1, -1);
    }
  }
  return /^'.*'$/s.test(text) ? text.slice(1, -1).replaceAll("''", "'") : text;
}

/** The values of a property, whichever way it writes a list. */
function valuesOf({ lines, first }: Line): string[] {
  const inline = /^\[(?!\[)(.*)\]$/.exec(first)?.[1];
  const items =
    inline === undefined
      ? [first, ...lines.slice(1).map((line) => line.replace(/^\s*-\s+/, ''))]
      : (inline.match(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+/g) ?? []);
  return items.map(plain).filter(Boolean);
}

/** The value of one property, or null. */
export function propertyOf(properties: string, key: string): string | null {
  const line = linesOfProperties(properties).find((one) => one.key === key);
  return (line && valuesOf(line)[0]) ?? null;
}

/** Other names of a page, as Obsidian knows them. */
export function aliasesOf(properties: string): string[] {
  const line = linesOfProperties(properties).find((one) => one.key === 'aliases');
  return line ? valuesOf(line) : [];
}

/**
 * Do two sets of properties mean the same? Obsidian writes them again in its own order and with other
 * quotes, which is no change by the player.
 */
const saysTheSame = (a: Line[], b: Line[]) => {
  const say = (lines: Line[]) =>
    JSON.stringify(
      lines.map((line) => [line.key, flat(valuesOf(line).join('\n'))]).sort(([x], [y]) => (x < y ? -1 : 1)),
    );
  return say(a) === say(b);
};

/**
 * The app's properties, with those the player added to the file. `known` are the names the app uses, also
 * the ones that are empty now. `wasOurs` says which other names came from the app, so one that was changed
 * or hidden there goes. A file that says the same already keeps its own way of writing it.
 */
export function mergeProperties(
  ours: string,
  found: string,
  known: ReadonlySet<string>,
  wasOurs: (alias: string) => boolean = () => false,
): string {
  const mine = linesOfProperties(ours);
  const theirs = linesOfProperties(found);
  const extra = theirs.filter(({ key }) => !known.has(key));
  // Other names for a note are the one thing people like to add to a list of the app.
  const own = mine.find(({ key }) => key === 'aliases');
  const added = aliasesOf(found).filter((name) => !(own && valuesOf(own).includes(name)) && !wasOurs(name));
  const merged = mine.map((line) =>
    line === own
      ? { ...line, lines: [...line.lines, ...added.map((name) => `  - ${JSON.stringify(name)}`)] }
      : line,
  );
  if (!own && added.length > 0) {
    extra.unshift({
      key: 'aliases',
      first: '',
      lines: ['aliases:', ...added.map((name) => `  - ${JSON.stringify(name)}`)],
    });
  }
  const all = [...merged, ...extra];
  if (saysTheSame(all, theirs)) return found;
  return ['---', ...all.flatMap(({ lines }) => lines), '---'].join('\n');
}

/** Without one property, for a copy that isn't the page itself. */
export const withoutProperty = (properties: string, key: string): string => {
  const rest = linesOfProperties(properties).filter((line) => line.key !== key);
  return rest.length > 0 ? ['---', ...rest.flatMap(({ lines }) => lines), '---'].join('\n') : '';
};

/**
 * Obsidian shows the name of a file as its title. A note whose first line is that name leaves the line out of
 * the file, so it isn't there twice, and giving the file another name changes the note.
 */
export const isNamedBy = (text: string, fileName: string) => text.split('\n')[0].trim() === fileName;

/** The first line, and the empty lines under it. */
const firstBreak = /^[^\n]*((?:\n[ \t]*(?=\n))*\n?)/;

/** A note without the line that is the name of its file. */
export const withoutTitle = (text: string) => text.replace(firstBreak, '');

/** Puts the name back on top. `earlier` is the note as it was, for the room under its first line. */
export const withTitle = (title: string, words: string, earlier = '') =>
  words ? `${title}${firstBreak.exec(earlier)?.[1] || '\n\n'}${words}` : title;

/** The folder a path is in, with its slash, or empty. */
export const folderOfPath = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);
/** The name a file shows in Obsidian. */
export const titleOfPath = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');

/** Where a link in a file goes, from the folder everything is in. Null when it leads out of it. */
export function followLink(from: string, target: string): string | null {
  const parts = /^\.\.?\//.test(target) ? folderOfPath(from).split('/').filter(Boolean) : [];
  for (const part of target.split('/')) {
    if (part === '..') {
      if (parts.pop() === undefined) return null;
    } else if (part !== '.' && part !== '') parts.push(part);
  }
  return parts.join('/').replace(/\.md$/i, '');
}

const link = /(!?)\[\[([^[\]|\n#^]+)([^[\]|\n]*)(?:\|([^[\]\n]+))?\]\]/g;

/** Links as the app writes them, with only a name. `nameAt` says what a link goes to, or null. */
export const readLinks = (text: string, nameAt: (target: string) => string | null): string =>
  text.includes('[[')
    ? text.replace(link, (all, mark: string, target: string, part: string, label?: string) => {
        const name = mark ? null : nameAt(target.trim());
        if (name === null || !canLinkTo(name)) return all;
        if (label === undefined) return sameName(name) === sameName(target) ? all : `[[${name}${part}]]`;
        return !part && sameName(label) === sameName(name)
          ? `[[${label.trim()}]]`
          : `[[${name}${part}|${label}]]`;
      })
    : text;
