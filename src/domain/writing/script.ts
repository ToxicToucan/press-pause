/** Outlines for scripts, and how long one takes to say. A new outline is an entry in the list. */

import { formatDate, today } from '@/domain/basics/dates';
import { ValidationError } from '@/domain/basics/errors';
import { fileName } from '@/domain/games/game';

import type { SharedDocument, DocumentSection } from './document';
import { toWords } from './markdown';
import { readTexts, type Reading } from './reading';

/** A name for a part, and what shows on its page while it is empty. */
type Outlined = readonly [title: string, hint: string];
type Outline = {
  label: string;
  /** What to say about it where one is picked, when the names of its parts would be too long. */
  about?: string;
  /** Short lines to talk from, not every word. How long that takes can't be told from the words. */
  isPoints?: boolean;
  parts: readonly Outlined[];
};

const hook: Outlined = [
  'Hook',
  'What makes someone keep watching? Start with the moment that surprised you.',
];
const verdict: Outlined = ['Verdict', 'Who should play it, and who shouldn’t? Say it in one sentence first.'];
const point = 'One thing you want to say, and the moment in the game that shows it.';
const place = 'What is it, and why does it belong at this place?';

const outlines = {
  review: {
    label: 'Review',
    parts: [
      hook,
      ['Story', 'What is it about, without giving too much away? What did it make you feel?'],
      ['Gameplay', 'What do you do most of the time? What feels good, and what gets in the way?'],
      ['Look and sound', 'What does it look and sound like? Name one place or one song.'],
      verdict,
    ],
  },
  essay: {
    label: 'Video essay',
    about: 'Hook, Question, three points, Other side, Ending',
    parts: [
      hook,
      ['Question', 'What do you want to find out about this game? Ask it the way you would ask a friend.'],
      ['Point 1', point],
      ['Point 2', point],
      ['Point 3', point],
      ['Other side', 'What would someone who disagrees say? What do you answer?'],
      ['Ending', 'What is the answer to your question? What should people remember?'],
    ],
  },
  points: {
    label: 'Talking points',
    about: 'Short lines to talk from, not every word',
    isPoints: true,
    parts: [
      ['Opening', 'What did you notice that nobody talks about? One short line is enough.'],
      ['Example 1', 'A moment from your journal that shows it. A few words for each thing to say.'],
      ['Example 2', 'Another moment, from a different part of the game.'],
      ['Example 3', 'The moment that shows it best.'],
      ['Another view', 'How could someone else see it?'],
      ['Ending', 'The thought to leave people with.'],
      ['Footage', 'What should be on screen, and when?'],
    ],
  },
  quick: {
    label: 'Quick review',
    parts: [
      ['What it is', 'What kind of game is it? Say it so someone who never heard of it gets it.'],
      ['Best part', 'What would you show a friend first?'],
      ['Worst part', 'What nearly made you stop, or did?'],
      verdict,
    ],
  },
  retro: {
    label: 'Old game today',
    parts: [
      hook,
      ['Back then', 'When did it come out, and what was special about it?'],
      ['Playing it now', 'What still works, and what feels old?'],
      ['How to play it', 'Which version did you play, and what should people know before they start?'],
      ['Verdict', 'Is it worth playing today, and for whom?'],
    ],
  },
  story: {
    label: 'Story and theories',
    about: 'Spoiler warning, the story, your theory, the proof',
    parts: [
      ['Spoiler warning', 'How much do you give away, and who should come back later?'],
      ['The world', 'Where does it happen, and what does someone need to know first?'],
      ['What happens', 'What are the moments that matter, in order?'],
      ['What it means', 'What do you think is really going on? Say what is only a theory.'],
      ['The proof', 'Which clues point there, and which ones don’t fit?'],
      ['Ending', 'What stays open? What did it leave you with?'],
    ],
  },
  journey: {
    label: 'My playthrough',
    parts: [
      ['Why I started', 'What did you expect?'],
      ['First hours', 'What did you think at the start? Your first notes still know.'],
      ['Turning point', 'When did it change for you, for better or worse?'],
      ['Hardest part', 'Where were you stuck, and how did you get past it?'],
      ['Looking back', 'What do you think now that you didn’t at the start?'],
    ],
  },
  versus: {
    label: 'Two games compared',
    parts: [
      ['Why these two', 'What made you think of them together?'],
      ['What they share', 'What do both of them do?'],
      ['This game', 'What does it do better? Which moment shows it?'],
      ['The other game', 'What does that one do better?'],
      ['Which one', 'Which would you give to whom?'],
    ],
  },
  top: {
    label: 'Top five',
    about: 'Intro, Number 5 to Number 1, Ending',
    parts: [
      ['Intro', 'What are you counting, and how did you choose?'],
      ['Number 5', place],
      ['Number 4', place],
      ['Number 3', place],
      ['Number 2', place],
      ['Number 1', place],
      ['Ending', 'What nearly made it? What would other people have picked?'],
    ],
  },
  blank: {
    label: 'Script',
    about: 'One empty part',
    parts: [['Part 1', 'Write it the way you would say it.']],
  },
} satisfies Record<string, Outline>;

/** What a script starts as. It only fills in the first parts: every one can be changed later. */
export type ScriptKind = keyof typeof outlines;
export const scriptKinds: Record<ScriptKind, Outline> = outlines;

/** Those shown at once where a script starts, and those behind More outlines. Blank always comes last. */
export const mainKinds: ScriptKind[] = ['review', 'essay', 'points'];
export const moreKinds: ScriptKind[] = ['quick', 'retro', 'story', 'journey', 'versus', 'top'];

export const partTitles = (kind: ScriptKind): string[] => scriptKinds[kind].parts.map(([title]) => title);

export const describeOutline = (kind: ScriptKind): string =>
  scriptKinds[kind].about ?? partTitles(kind).join(', ');

export const toScriptKind = (saved: string): ScriptKind =>
  Object.hasOwn(scriptKinds, saved) ? (saved as ScriptKind) : 'blank';

const sameTitle = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase();

/** Shown on the empty page of a part, to get going. A part can come from another outline than its script. */
export function hintFor(title: string, kind: ScriptKind): string {
  for (const one of [kind, ...mainKinds, ...moreKinds]) {
    const found = scriptKinds[one].parts.find(([name]) => sameTitle(name, title));
    if (found) return found[1];
  }
  if (/^point \d+$/i.test(title.trim())) return point;
  if (/^number \d+$/i.test(title.trim())) return place;
  return scriptKinds[kind].isPoints
    ? 'A few words for each thing to say, on a line of its own.'
    : 'Write it the way you would say it.';
}

const longestTitle = 60;

/** Checks the name of a script or of a part of one. `what` is the word for it in the message. */
function parseName(typed: string, what: string): string {
  const title = typed.replace(/\s+/g, ' ').trim();
  if (!title) throw new ValidationError(`Give the ${what} a name.`);
  if (Array.from(title).length > longestTitle) {
    throw new ValidationError(`Keep the name under ${longestTitle} characters.`);
  }
  return title;
}

export const parsePartTitle = (typed: string) => parseName(typed, 'part');
export const parseScriptName = (typed: string) => parseName(typed, 'script');

/** What a new script is called: what it started as, with a number when there is one like it. */
export function nameForNew(kind: ScriptKind, taken: string[]): string {
  const { label } = scriptKinds[kind];
  let name = label;
  for (let number = 2; taken.some((one) => sameTitle(one, name)); number += 1) name = `${label} ${number}`;
  return name;
}

/** Names worth offering for another part: first those its own outline has, then the usual ones. */
export function partIdeas({
  kind,
  parts,
}: {
  kind: ScriptKind;
  parts: Pick<ScriptPart, 'title'>[];
}): string[] {
  const points = parts.filter(({ title }) => /^point \d+$/i.test(title)).length;
  const own = kind === 'blank' ? [] : partTitles(kind).filter((title) => !/^point \d+$/i.test(title));
  const all = [...own, ...partTitles('review'), 'Question', `Point ${points + 1}`, 'Other side', 'Ending'];
  return [...new Set(all)].filter((title) => !parts.some((part) => sameTitle(part.title, title)));
}

export type ScriptPart = {
  id: string;
  title: string;
  /** Markdown as typed. Empty until something is written. */
  text: string;
};

export type Script = { id: string; kind: ScriptKind; name: string; parts: ScriptPart[] };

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

/**
 * One script of a game. `script` is null until one is started, and notes can wait before that. The notes
 * are those in its parts and those that wait, which all scripts of the game share.
 */
export type ScriptPage = {
  script: Script | null;
  notes: ScriptNote[];
  /** Every script of the game, the oldest first. */
  scripts: Script[];
};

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

/** How many things there are to say: every line with words on it. */
const countPoints = (text: string): number => text.split('\n').filter((line) => countWords(line) > 0).length;

/** Such as 3:36. */
export const clockOf = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The same out loud. */
export function sayClock(seconds: number): string {
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  const count = (number: number, unit: string) => `${number} ${unit}${number === 1 ? '' : 's'}`;
  return [minutes > 0 && count(minutes, 'minute'), (rest > 0 || minutes === 0) && count(rest, 'second')]
    .filter(Boolean)
    .join(' ');
}

export const secondsOf = ({ parts }: Pick<Script, 'parts'>, speed: TalkSpeed): number =>
  parts.reduce((sum, { text }) => sum + secondsToSay(text, speed), 0);

const describePoints = (count: number) => `${count} ${count === 1 ? 'point' : 'points'}`;

/** How much is in one text of a script, to see and to hear: its time, or how many points there are to talk about. */
export function sizeOf(text: string, kind: ScriptKind, speed: TalkSpeed): { shown: string; said: string } {
  if (scriptKinds[kind].isPoints) {
    const points = describePoints(countPoints(text));
    return { shown: points, said: points };
  }
  const seconds = secondsToSay(text, speed);
  return { shown: clockOf(seconds), said: sayClock(seconds) };
}

/** The same for a whole script. */
export const sizeOfAll = ({ kind, parts }: Pick<Script, 'kind' | 'parts'>, speed: TalkSpeed): string =>
  scriptKinds[kind].isPoints
    ? describePoints(countPoints(parts.map(({ text }) => text).join('\n')))
    : clockOf(secondsOf({ parts }, speed));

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
  { script, notes }: Pick<ScriptPage, 'script' | 'notes'>,
  { gameTitle, speed, leavesOut }: Sharing,
): SharedDocument {
  const kind = script?.kind ?? 'blank';
  const { isPoints } = scriptKinds[kind];
  const label = script?.name ?? scriptKinds[kind].label;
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
    // Talking points take as long as the player talks, so only a script has its time in the file.
    const seconds = has('script') && !isPoints ? secondsToSay(text, speed) : 0;
    sections.push({
      label: seconds > 0 ? `${title} (${clockOf(seconds)})` : title,
      text: body.join('\n\n'),
    });
  }
  const waiting = has('saved') ? notesOf(visible, null) : [];
  if (waiting.length > 0) {
    sections.push({ label: 'Saved for the script', text: waiting.map(noteLine).join('\n') });
  }
  const total = script && has('script') && !isPoints ? secondsOf(script, speed) : 0;
  return {
    name: fileName(`${gameTitle} ${label}`),
    title: gameTitle,
    about: [label, total > 0 && `${clockOf(total)} to say`, formatDate(today())].filter(Boolean).join(' · '),
    sections,
  };
}
