/**
 * What the player wrote, as a document that can become Markdown, plain text or the page a PDF is
 * made from.
 */

import { describeCount } from '@/domain/journal/counter';
import { formatDate, today } from '@/domain/basics/dates';
import { withoutHiddenText, type Entry } from '@/domain/journal/entry';
import { nameOfKind } from '@/domain/journal/note-categories';
import { fileName } from '@/domain/games/game';
import { staysInApp } from '@/domain/journal/hidden';
import type { OwnTab } from '@/domain/games/own-tab';
import type { Person } from '@/domain/world/person';
import { placeChain, type Place } from '@/domain/world/place';

import { readMarkdown, titleOf, type MarkdownLine, type Style } from './markdown';
import { factsOf, readEntry, readPerson, readPlace, type Reading } from './reading';

/** What the player wrote, on its way out of the app as a file. Any page can make one, such as a script. */
export type SharedDocument = {
  /** What the file is called, without its ending. */
  name: string;
  /** Null where the words have a name of their own, as most notes do. */
  title: string | null;
  /** Where it is from. Only a PDF says it, small at the top, so the other files hold nothing but the words. */
  about: string | null;
  sections: DocumentSection[];
  /** Drawings as SVG. Only a PDF can hold them. */
  drawings?: string[];
};

export type DocumentSection = {
  label: string | null;
  /** Markdown, as it was typed. */
  text: string;
  /** Every sign counts, so none of them is read as Markdown. */
  isCode?: boolean;
};

export const documentKinds = {
  pdf: 'PDF',
  txt: 'Text (TXT)',
  md: 'Markdown (MD)',
} as const;

export type DocumentKind = keyof typeof documentKinds;

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

type About = { title?: string | null; about?: string | null; name?: string };

/** One text. It is named after its first line unless `name` or `title` says otherwise. */
export const textDocument = (
  text: string,
  { title = null, about = null, name }: About = {},
): SharedDocument => ({
  name: fileName(name ?? title ?? titleOf(text)),
  title,
  about,
  sections: text.trim() ? [{ label: null, text }] : [],
});

/** The texts of a page to read. Make the reading from a record without its hidden parts. */
export function readingDocument({ passages }: Reading, about: About = {}): SharedDocument {
  const [first] = passages;
  return {
    ...textDocument(first?.isCode ? '' : (first?.text ?? ''), {
      ...about,
      name: about.name ?? about.title ?? (first?.isCode ? oneLine(first.text) : undefined),
    }),
    sections: passages.map(({ label, text, isCode }) => ({
      label,
      text,
      isCode,
    })),
  };
}

type Around = {
  /** Every entry of its game. */
  all: Entry[];
  tabs: OwnTab[];
  gameTitle: string;
  /** As SVG. They stay out while anything about the note is hidden, because they can tell. */
  drawings?: string[];
};

/** A note or a to-do as it may leave the app, or null when what it says is hidden. */
export function entryDocument(
  entry: Entry,
  { all, tabs, gameTitle, drawings = [] }: Around,
): SharedDocument | null {
  const visible = withoutHiddenText(all);
  if (!visible.some(({ id }) => id === entry.id)) return null;
  const { kind, text, doneAt, counter, createdAt } = entry;
  const written = formatDate(today(new Date(createdAt)));
  const about = [gameTitle, nameOfKind(entry, tabs), written].join(' · ');
  const document = readingDocument(readEntry(entry, visible), { about });
  // A to-do of one line is a box to tick in every other app too.
  if (kind === 'todo' && !text.trim().includes('\n') && readMarkdown(text)[0].kind === 'text') {
    document.sections[0].text = `- [${doneAt ? 'x' : ' '}] ${text.trim()}`;
  }
  const hidden = new Set(all.filter((other) => other.hidden.includes('text')).map(({ id }) => id));
  const steps = entry.steps.filter(({ id }) => !hidden.has(id));
  if (counter.count !== null) document.sections.push({ label: null, text: describeCount(counter) });
  if (steps.length > 0) {
    const lines = steps.map(
      (step) => `- [${step.doneAt ? 'x' : ' '}] ${oneLine(step.text)}${step.optional ? ' (optional)' : ''}`,
    );
    document.sections.push({ label: 'Steps', text: lines.join('\n') });
  }
  if (entry.hidden.length === 0 && drawings.length > 0) document.drawings = drawings;
  return document;
}

/** A character or a group, or null when their name is hidden. */
export function personDocument(person: Person, about: string): SharedDocument | null {
  if (staysInApp(person)) return null;
  const document = readingDocument(readPerson(person), {
    title: person.name,
    about,
  });
  const facts = factsOf(person).map(([label, value]) => `**${label}:** ${oneLine(value)}`);
  if (facts.length > 0) {
    // After what they look like and before the notes, as on their page.
    document.sections.splice(person.description?.trim() ? 1 : 0, 0, {
      label: null,
      text: facts.join('\n'),
    });
  }
  return document;
}

/** A place and the notes about it, or null when its name is hidden, or that of a place around it. */
export function placeDocument(place: Place, places: Place[], gameTitle: string): SharedDocument | null {
  if (placeChain(place.id, places).some(staysInApp)) return null;
  return readingDocument(readPlace(place), {
    title: place.name,
    about: `${gameTitle} · Place`,
  });
}

/** One more sign than the longest row of them inside, so the code can't end it. */
function fenced(text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([row]) => row.length));
  const sign = '`'.repeat(longest + 1);
  return `${sign}\n${text}\n${sign}`;
}

const joined = (parts: (string | null)[]) => `${parts.filter(Boolean).join('\n\n')}\n`;

/** The player's own Markdown, letter for letter. */
export const toMarkdownFile = ({ title, sections }: SharedDocument): string =>
  joined([
    title && `# ${oneLine(title)}`,
    ...sections.flatMap(({ label, text, isCode }) => [
      label && `## ${label}`,
      isCode ? fenced(text) : text.trimEnd(),
    ]),
  ]);

/** A web address stays readable where nothing can be tapped. */
const plainRun = (text: string, from: number, to: number, { url }: Style) => {
  const words = text.slice(from, to);
  return url && url !== words ? `${words} (${url})` : words;
};

const marks = { bullet: '- ', task: '[ ] ', number: '', quote: '> ' } as const;

/** Without the signs of Markdown, but lists still look like lists. */
function plainText(text: string): string {
  return readMarkdown(text)
    .flatMap((line) => {
      const { kind, level, done, runs } = line;
      if (kind === 'fence') return [];
      if (kind === 'rule') return ['-----'];
      const words = runs
        .filter(({ style }) => !style.sign)
        .map(({ from, to, style }) => plainRun(text, from, to, style))
        .join('');
      const mark = done ? '[x] ' : kind in marks ? marks[kind as keyof typeof marks] : '';
      return [
        `${'  '.repeat(level * Number(isItem(line)))}${mark}${kind === 'number' ? words.trimStart() : words}`,
      ];
    })
    .join('\n')
    .trimEnd();
}

/**
 * The document as a plain text file, without the signs of Markdown. Code keeps every sign, because there
 * they mean something.
 */
export const toTextFile = ({ title, sections }: SharedDocument): string =>
  joined([
    title && oneLine(title),
    ...sections.map(({ label, text, isCode }) =>
      [label && `${label}:`, isCode ? text : plainText(text)].filter(Boolean).join('\n'),
    ),
  ]);

const isItem = ({ kind }: MarkdownLine) => kind === 'bullet' || kind === 'task' || kind === 'number';

const safe = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[sign]!,
  );

const tags: [keyof Style, string][] = [
  ['code', 'code'],
  ['marked', 'mark'],
  ['strike', 's'],
  ['italic', 'em'],
  ['bold', 'strong'],
];

/** The words of a line with their looks. `from` leaves out what stands in front of them. */
const drawn = (text: string, { runs }: MarkdownLine, from = 0) =>
  runs
    .filter((run) => !run.style.sign && run.from >= from)
    .map(({ from: start, to, style }) => {
      const words = tags.reduce(
        (inside, [look, tag]) => (style[look] ? `<${tag}>${inside}</${tag}>` : inside),
        safe(text.slice(start, to)),
      );
      return style.url ? `<a href="${safe(style.url)}">${words}</a>` : words;
    })
    .join('');

/** Draws Markdown the way the app does: each line the player ended stays a line of its own. */
function toBody(text: string): string {
  const blocks: {
    kind: string;
    open: string;
    lines: string[];
    close: string;
  }[] = [];
  const lines = readMarkdown(text);
  for (const line of lines) {
    const { kind, level, done, words, from, to } = line;
    const last = blocks.at(-1);
    const add = (open: string, inside: string, close: string) =>
      blocks.push({ kind, open, lines: [inside], close });
    if (kind === 'fence') blocks.push({ kind, open: '', lines: [], close: '' });
    else if (kind === 'rule') add('<hr>', '', '');
    else if (kind === 'heading') add(`<h${level}>`, drawn(text, line), `</h${level}>`);
    else if (isItem(line)) {
      const mark =
        kind === 'bullet'
          ? '•'
          : kind === 'number'
            ? safe(text.slice(from, words).trim())
            : `<span class="box">${done ? '✓' : ''}</span>`;
      const open = `<div class="item${done ? ' done' : ''}" style="margin-left:${level * 18}pt"><span class="mark">${mark}</span><span class="words">`;
      add(open, drawn(text, line, words), '</span></div>');
    } else if (kind === 'quote' || kind === 'code') {
      const tag = kind === 'code' ? 'pre' : 'blockquote';
      if (last?.kind === kind) last.lines.push(drawn(text, line));
      else add(`<${tag}>`, drawn(text, line), `</${tag}>`);
    } else if (!text.slice(from, to).trim()) {
      // An empty line only ends what was before it.
      blocks.push({ kind: 'space', open: '', lines: [], close: '' });
    } else if (
      last &&
      (last.kind === 'text' || (/^\s{2}/.test(text.slice(from, to)) && isListKind(last.kind)))
    ) {
      // Words moved in under a list belong to the item above them.
      last.lines.push(drawn(text, line));
    } else add('<p>', drawn(text, line), '</p>');
  }
  return blocks
    .map(({ kind, open, lines: some, close }) => open + some.join(kind === 'code' ? '\n' : '<br>') + close)
    .join('\n');
}

const isListKind = (kind: string) => kind === 'bullet' || kind === 'task' || kind === 'number';

/** Made for paper: black on white and in the phone's own letters, whatever the theme is. */
const look = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #1c1c1e; background: #fff; font: 11.5pt/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif;
    overflow-wrap: anywhere; -webkit-text-size-adjust: 100%; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .about { margin: 0 0 14pt; color: #6b6b70; font-size: 9pt; }
  h1, h2, h3, h4, h5, h6 { margin: 16pt 0 5pt; line-height: 1.25; break-after: avoid; }
  h1 { font-size: 21pt; } h2 { font-size: 15.5pt; } h3 { font-size: 13pt; } h4, h5, h6 { font-size: 11.5pt; }
  .about + * { margin-top: 0; }
  p { margin: 0 0 8pt; orphans: 2; widows: 2; }
  .item { position: relative; margin: 0 0 3pt; padding-left: 18pt; }
  .item + p, .item + pre, .item + blockquote { margin-top: 9pt; }
  .mark { position: absolute; left: 0; min-width: 12pt; }
  .box { display: inline-block; width: 9.5pt; height: 9.5pt; border: 0.9pt solid #55555a; border-radius: 1.5pt;
    font-size: 8.5pt; font-weight: 700; line-height: 8pt; text-align: center; vertical-align: -0.5pt; }
  .done .words { color: #6b6b70; text-decoration: line-through; }
  .label { margin: 13pt 0 3pt; font-size: 9.5pt; font-weight: 600; color: #6b6b70; break-after: avoid; }
  blockquote { margin: 0 0 8pt; padding: 1pt 0 1pt 10pt; border-left: 2.5pt solid #b9b9be; color: #48484c; }
  code, pre { font-family: ui-monospace, Menlo, monospace; font-size: 10pt; background: #f1f1f3; }
  code { padding: 0.5pt 2.5pt; border-radius: 2pt; }
  pre { margin: 0 0 8pt; padding: 7pt 9pt; white-space: pre-wrap; }
  pre code { padding: 0; background: none; }
  mark { background: #ffe58a; color: inherit; }
  a { color: #0b57c2; }
  .drawing { margin: 10pt 0; break-inside: avoid; }
  .drawing svg { display: block; max-width: 100%; max-height: 420pt; height: auto; }
  hr { margin: 13pt 0; border: 0; border-top: 0.75pt solid #c9c9ce; }
`;

/** The page a PDF is printed from. It loads nothing, and everything typed in it is only text. */
export function toHtml({ name, title, about, sections, drawings = [] }: SharedDocument): string {
  const body = [
    about && `<div class="about">${safe(about)}</div>`,
    title && `<h1>${safe(oneLine(title))}</h1>`,
    ...sections.map(({ label, text, isCode }) => {
      const words = isCode ? `<pre>${safe(text)}</pre>` : toBody(text);
      return label ? `<div class="label">${safe(label)}</div>\n${words}` : words;
    }),
    ...drawings.map((drawing) => `<div class="drawing">${drawing}</div>`),
  ];
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(name)}</title><style>${look}</style></head>
<body>
${body.filter(Boolean).join('\n')}
</body></html>`;
}
