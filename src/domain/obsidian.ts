/** How notes are written so that Obsidian reads them. Nothing here knows about the journal. */

/** Long enough to recognize, and short enough for every phone, PC and cloud drive in any alphabet. */
const longestName = 60;
/** Names Windows keeps for itself, with or without an extension. */
const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A file name that works in Obsidian's links, and on Windows, Mac and iPhone. */
export function toFileName(text: string): string {
  const name = Array.from(
    text
      .normalize('NFC')
      // Obsidian can't link to names with # ^ [ ] or |, and Windows refuses the rest.
      .replace(/[\\/:*?"<>|#^[\]\p{Cc}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, longestName)
    .join('')
    // A dot in front hides a file, and Windows drops one at the end.
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (!name) return 'Untitled';
  return reserved.test(name) ? `${name} -` : name;
}

/** Hands out each name once per folder. Phones and PCs treat "Mill" and "mill" as one file. */
export function createNamer(used: Iterable<string> = []) {
  const taken = new Set(Array.from(used, (path) => path.toLowerCase()));
  /** `own` is the name it has now, which it may keep. */
  return (folder: string, text: string, own?: string | null): string => {
    const name = toFileName(text);
    const isTaken = (path: string) =>
      taken.has(path.toLowerCase()) && path.toLowerCase() !== own?.toLowerCase();
    let path = `${folder}${name}`;
    for (let count = 2; isTaken(path); count++) path = `${folder}${name} ${count}`;
    taken.add(path.toLowerCase());
    return path;
  };
}

export const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** `path` starts at the vault and has no .md. */
export const wikiLink = (path: string, words?: string): string => {
  const label = words && words.replace(/[[\]|\s]+/g, ' ').trim();
  return label ? `[[${path}|${label}]]` : `[[${path}]]`;
};

/**
 * The player's own words. Their Markdown keeps working. Only what would make words
 * disappear is escaped: tags such as <A>, %% comments, and code blocks nobody closed.
 */
export function prose(text: string): string {
  const fences = text.match(/^\s*(```|~~~)/gm) ?? [];
  const closed = fences.length % 2 === 0;
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/<(?=[a-z!/?])/gi, '\\<')
    .replace(/%%/g, '\\%\\%')
    .replace(/^(\s*)(```|~~~)/gm, (all, space: string, fence: string) =>
      closed ? all : `${space}${Array.from(fence, (letter) => `\\${letter}`).join('')}`,
    )
    .trim();
}

/** Every line but the first moved in, for inside a list item. */
export const indented = (text: string) => text.replace(/\n(?=[^\n])/g, '\n  ');
export const inItem = (text: string) => indented(prose(text));

export type Property = string | number | boolean | null | undefined | string[];

/** The properties at the top of a note. Empty ones are left out, so unknown never reads as 0. */
export function properties(values: Record<string, Property>): string {
  const lines = Object.entries(values).flatMap(([name, value]) => {
    if (value === null || value === undefined || value === '' || value === false) return [];
    if (Array.isArray(value)) {
      return value.length > 0 ? [`${name}:`, ...value.map((item) => `  - ${JSON.stringify(item)}`)] : [];
    }
    // A bare day is a date to Obsidian. Any other text is quoted, so no word of it can be read as YAML.
    const isBare = typeof value !== 'string' || /^\d{4}-\d{2}-\d{2}$/.test(value);
    return [`${name}: ${isBare ? value : JSON.stringify(value)}`];
  });
  return ['---', ...lines, '---'].join('\n');
}
