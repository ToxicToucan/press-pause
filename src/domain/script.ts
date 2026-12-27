import type { SharedDocument, DocumentSection } from './document';
import { formatDate, today } from './dates';
import { ValidationError } from './errors';
import { fileName } from './game';
import { toWords } from './markdown';
import { readTexts, type Reading } from './reading';

/** What a script starts as. It only fills in the first parts: every one can be changed later. */
export const scriptKinds = {
  review: { label: 'Review', parts: ['Hook', 'Story', 'Gameplay', 'Look and sound', 'Verdict'] },
  essay: {
    label: 'Video essay',
    parts: ['Hook', 'Question', 'Point 1', 'Point 2', 'Point 3', 'Other side', 'Ending'],
  },
  blank: { label: 'Script', parts: ['Part 1'] },
} as const;
export type ScriptKind = keyof typeof scriptKinds;

export const toScriptKind = (saved: string): ScriptKind =>
  Object.hasOwn(scriptKinds, saved) ? (saved as ScriptKind) : 'blank';

/** Shown on the empty page of a part with that name, to get going. */
const hints: Record<string, string> = {
  hook: 'What makes someone keep watching? Start with the moment that surprised you.',
  story: 'What is it about, without giving too much away? What did it make you feel?',
  gameplay: 'What do you do most of the time? What feels good, and what gets in the way?',
  'look and sound': 'What does it look and sound like? Name one place or one song.',
  verdict: 'Who should play it, and who shouldn’t? Say it in one sentence first.',
  question: 'What do you want to find out about this game? Ask it the way you would ask a friend.',
  'other side': 'What would someone who disagrees say? What do you answer?',
  ending: 'What is the answer to your question? What should people remember?',
};
const point = 'One thing you want to say, and the moment in the game that shows it.';

export const hintFor = (title: string): string =>
  hints[title.trim().toLowerCase()] ??
  (/^point \d+$/i.test(title.trim()) ? point : 'Write it the way you would say it.');

const longestTitle = 60;

export function parsePartTitle(typed: string): string {
  const title = typed.replace(/\s+/g, ' ').trim();
  if (!title) throw new ValidationError('Give the part a name.');
  if (Array.from(title).length > longestTitle) {
    throw new ValidationError(`Keep the name under ${longestTitle} characters.`);
  }
  return title;
}

/** Names worth offering for another part: those of the ready-made scripts that aren't in this one. */
export function partIdeas(parts: Pick<ScriptPart, 'title'>[]): string[] {
  const taken = new Set(parts.map(({ title }) => title.toLowerCase()));
  const points = parts.filter(({ title }) => /^point \d+$/i.test(title)).length;
  const all = [...scriptKinds.review.parts, 'Question', `Point ${points + 1}`, 'Other side', 'Ending'];
  return all.filter((title) => !taken.has(title.toLowerCase()));
}

export type ScriptPart = {
  id: string;
  title: string;
  /** Markdown as typed. Empty until something is written. */
  text: string;
};

export type Script = { id: string; kind: ScriptKind; parts: ScriptPart[] };

/** What a script can take from the journal. `game` is the one review of the whole game. */
export const noteSources = ['entry', 'person', 'place', 'session', 'review', 'photo', 'game'] as const;
export type NoteSource = (typeof noteSources)[number];

/** One text of what was saved for a script. */
export type NoteText = { label: string | null; text: string; isCode?: boolean };

/** Something from the journal that is saved for the script. It is only a link, so the note itself stays as it is. */
export type ScriptNote = {
  id: string;
  /** Null while it waits for a part. */
  partId: string | null;
  source: NoteSource;
  sourceId: string;
  isUsed: boolean;
  /** Without the signs of Markdown. The harmless name while the real one is hidden. */
  title: string;
  /** What it is, in a word or two. */
  about: string;
  /** For a photo that may show. */
  pictureId: string | null;
  /** Everything it says that may show. */
  texts: NoteText[];
  /** Its name is hidden, so it stays out of what leaves the app. */
  isHidden: boolean;
  /** Something about it is hidden. */
  hidesSome: boolean;
  /** False for something from another playthrough, whose page can't open. */
  canOpen: boolean;
};

/** All of it for one game. `script` is null until one is started, and notes can wait before that. */
export type ScriptPage = { script: Script | null; notes: ScriptNote[] };

/** How fast the player talks, in words a minute. */
export const talkSpeeds = {
  slow: { label: 'Slow', words: 130 },
  normal: { label: 'Normal', words: 150 },
  fast: { label: 'Fast', words: 175 },
} as const;
export type TalkSpeed = keyof typeof talkSpeeds;

export const toTalkSpeed = (saved: string | null): TalkSpeed =>
  saved !== null && Object.hasOwn(talkSpeeds, saved) ? (saved as TalkSpeed) : 'normal';

/** Minutes to aim for. */
export const scriptLengths = [5, 8, 12, 20] as const;

export const toScriptLength = (saved: string | null): number | null =>
  scriptLengths.find((minutes) => String(minutes) === saved) ?? null;

const countWords = (text: string) =>
  toWords(text)
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** How long it takes to say, in whole seconds. */
export const secondsToSay = (text: string, speed: TalkSpeed): number =>
  Math.round((countWords(text) / talkSpeeds[speed].words) * 60);

/** Such as 3:36. */
export const clockOf = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The same out loud. */
export function sayClock(seconds: number): string {
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  const count = (number: number, unit: string) => `${number} ${unit}${number === 1 ? '' : 's'}`;
  return [
    minutes > 0 && count(minutes, 'minute'),
    (rest > 0 || minutes === 0) && count(rest, 'second'),
  ]
    .filter(Boolean)
    .join(' ');
}

export const secondsOf = ({ parts }: Pick<Script, 'parts'>, speed: TalkSpeed): number =>
  parts.reduce((sum, { text }) => sum + secondsToSay(text, speed), 0);

export const notesOf = (notes: ScriptNote[], partId: string | null): ScriptNote[] =>
  notes.filter((note) => note.partId === partId);

/** "1 of 3 used" */
export const describeUse = (notes: ScriptNote[]): string =>
  `${notes.filter(({ isUsed }) => isUsed).length} of ${notes.length} used`;

/** The whole script to read or to hear. */
export const readScript = ({ parts }: Pick<Script, 'parts'>): Reading =>
  readTexts(parts.map(({ id, title, text }) => [id, title, text]));

/** What the player can leave out of the file. */
export const shareParts = ['script', 'notes', 'saved'] as const;
export type SharePart = (typeof shareParts)[number];

export const toLeftOut = (saved: string | null): SharePart[] =>
  shareParts.filter((part) => saved?.split(',').includes(part));

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Its signs mean nothing on one line in a list, and a code keeps all of them. */
const inList = ({ label, text, isCode }: NoteText) => {
  const words = isCode && !text.includes('`') ? `\`${oneLine(text)}\`` : oneLine(toWords(text));
  return label ? `${label}: ${words}` : words;
};

const noteLine = ({ isUsed, about, title, texts }: ScriptNote) => {
  const [first = title, ...rest] = texts.map(inList);
  return [`- [${isUsed ? 'x' : ' '}] ${first} (${about})`, ...rest.map((text) => `  ${text}`)].join('\n');
};

type Sharing = { gameTitle: string; speed: TalkSpeed; leavesOut: SharePart[] };

/** The script as one file. What is hidden has to be out of `notes` already, unless the player asked for it. */
export function scriptDocument(
  { script, notes }: ScriptPage,
  { gameTitle, speed, leavesOut }: Sharing,
): SharedDocument {
  const label = scriptKinds[script?.kind ?? 'blank'].label;
  const has = (part: SharePart) => !leavesOut.includes(part);
  const visible = notes.filter(({ isHidden }) => !isHidden);
  const sections: DocumentSection[] = [];
  for (const { id, title, text } of script?.parts ?? []) {
    const mine = has('notes') ? notesOf(visible, id) : [];
    const body = [
      has('script') && text.trimEnd(),
      mine.length > 0 && `**Notes to use**\n\n${mine.map(noteLine).join('\n')}`,
    ].filter((part) => typeof part === 'string' && part.trim() !== '');
    if (body.length === 0) continue;
    const seconds = has('script') ? secondsToSay(text, speed) : 0;
    sections.push({
      label: seconds > 0 ? `${title} (${clockOf(seconds)})` : title,
      text: body.join('\n\n'),
    });
  }
  const waiting = has('saved') ? notesOf(visible, null) : [];
  if (waiting.length > 0) {
    sections.push({ label: 'Saved for the script', text: waiting.map(noteLine).join('\n') });
  }
  const total = script && has('script') ? secondsOf(script, speed) : 0;
  return {
    name: fileName(`${gameTitle} ${label}`),
    title: gameTitle,
    about: [label, total > 0 && `${clockOf(total)} to say`, formatDate(today())].filter(Boolean).join(' · '),
    sections,
  };
}
