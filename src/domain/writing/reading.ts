/**
 * Cuts what the player wrote into lines, for reading and for hearing it. Both come from one list,
 * so they never differ.
 */

import { clueKinds, whatItNeeds } from '@/domain/journal/clues';
import { describeCount } from '@/domain/journal/counter';
import type { Entry } from '@/domain/journal/entry';
import { didLabel, goingLabel, nextOf } from '@/domain/sessions/going';
import { asSentence, sentence, type Statement } from '@/domain/listen/narration';
import type { Person } from '@/domain/world/person';
import type { Place } from '@/domain/world/place';
import type { Session } from '@/domain/sessions/session';

import { readMarkdown, wordsBetween } from './markdown';

/** A piece of what the player wrote: as it is on the page, and as it is said. */
export type Line = Statement & { shown: string; from: number; to: number };

/** One text the player wrote. Its lines together are that text, letter for letter. */
export type Passage = { id: string; label: string | null; text: string; lines: Line[]; isCode: boolean };

/** A page to read: its texts, and everything Listen says, in that order. */
export type Reading = { passages: Passage[]; statements: Statement[] };

/** For while a page loads. */
export const nothingToRead: Reading = { passages: [], statements: [] };

/** Up to the end of a sentence or of a line, with the spaces after it. */
const piece = /[\s\S]*?(?:[.!?…]+["'”’)\]*_~=]*(?:\s+|$)|[。！？]+["'”’」』)]*\s*|\n\s*|$)/g;

/** Dots that end nothing, such as in "Dr. Vale", "J. Marsh" and "1. Find the key". */
const goesOn = /(?:^|[\s("'“‘])(?:Mr|Mrs|Ms|Dr|St|Lt|Sgt|vs|\p{Lu}|\d{1,3})\.[^\S\n]+$/u;

const isSaid = (text: string) => /[\p{L}\p{N}]/u.test(text);

/** Cuts a text into sentences, and leaves nothing out. */
export function toLines(id: string, text: string, isCode = false): Line[] {
  const parts: string[] = [];
  for (const next of text.match(piece) ?? []) {
    if (!next) continue;
    const last = parts.at(-1);
    // A row of dashes says nothing, so it stays with the words around it.
    if (last !== undefined && (goesOn.test(last) || !isSaid(last) || !isSaid(next))) {
      parts[parts.length - 1] = last + next;
    } else {
      parts.push(next);
    }
  }
  // The signs of all of it are read at once, because bold words can go on past the end of a sentence.
  const read = isCode ? [] : readMarkdown(text);
  let from = 0;
  return parts.map((shown, at) => {
    const to = from + shown.length;
    const words = wordsBetween(text, read, from, to);
    const line = { id: `${id}/${at}`, shown, from, to, text: isSaid(words) ? asSentence(words) : '' };
    from = to;
    return { ...line, source: null };
  });
}

type Text = [id: string, label: string | null, text: string | null | undefined, isCode?: boolean];

const toPassages = (texts: Text[]): Passage[] =>
  texts.flatMap(([id, label, text, isCode = false]) =>
    text?.trim() ? [{ id, label, text, isCode, lines: toLines(id, text, isCode) }] : [],
  );

const heading = (id: string, text: string): Statement => ({
  id,
  text: sentence(text),
  source: null,
});

const sayPassages = (passages: Passage[]): Statement[] =>
  passages.flatMap(({ id, label, lines }) => {
    const said = lines.filter(({ text }) => text);
    return label && said.length > 0 ? [heading(`${id}/label`, label), ...said] : said;
  });

/** Texts with nothing else to say between them. */
export function readTexts(texts: Text[]): Reading {
  const passages = toPassages(texts);
  return { passages, statements: sayPassages(passages) };
}

/** A note or a to-do. The rest of the journal names what it needs. */
export function readEntry(entry: Entry, all: Entry[]): Reading {
  const { text, details, discoveryType, clues, solution, counter, steps } = entry;
  const { passages, statements } = readTexts([
    // In a code every sign counts.
    ['text', null, text, discoveryType === 'code'],
    ['details', discoveryType === 'code' ? 'What it’s for' : 'More about it', details],
    ['needs', 'What it needs', whatItNeeds(entry, all)],
    // A guess is always called one, on the page and out loud.
    ...clues.map(({ kind, text: clue }, at): Text => [`clue-${at}`, clueKinds[kind], clue]),
    ['solution', 'How it turned out', solution],
  ]);
  const rest: Statement[] = [
    ...(counter.count !== null ? [heading('count', describeCount(counter))] : []),
    ...(steps.length > 0 ? [heading('steps', 'Steps')] : []),
    ...steps.map((step) => heading(step.id, `${step.text}${step.doneAt ? ', done' : ''}`)),
  ];
  return { passages, statements: [...statements, ...rest] };
}

/** What a session says: what was done in it, and then where to go from there. */
export const readSession = (session: Session, entries: Entry[]): Reading =>
  readTexts([
    ['notes', didLabel, session.notes],
    ['accomplished', 'You got done', session.accomplished],
    ['doing', 'You were doing', session.doing],
    ['place', 'Where you stopped', session.place],
    ['save', 'Which save', session.saveSlot],
    ['next', goingLabel, nextOf(session, entries)],
  ]);

type Facts = [label: string, value: string][];

/** What is known about someone in a word or two each. */
export const factsOf = ({ affiliation, status, firstMet, lastSeen }: Person): Facts =>
  (
    [
      ['Side', affiliation],
      ['Status', status],
      ['First met', firstMet],
      ['Last seen', lastSeen],
    ] as const
  ).flatMap(([label, value]): Facts => (value ? [[label, value]] : []));

/** The name comes first, so it is clear who it is about. Nothing to say when there is only a name. */
export function readPerson(person: Person): Reading {
  const look = readTexts([['description', null, person.description]]);
  const notes = readTexts([['notes', null, person.notes]]);
  const facts = factsOf(person).map(([label, value]) => heading(label, `${label}: ${value}`));
  const rest = [...look.statements, ...facts, ...notes.statements];
  return {
    passages: [...look.passages, ...notes.passages],
    statements: rest.length > 0 ? [heading('name', person.name), ...rest] : [],
  };
}

/** What Listen says about a place. Its name is only said when there is something about it to say. */
export function readPlace(place: Place): Reading {
  const { passages, statements } = readTexts([['notes', null, place.notes]]);
  return {
    passages,
    statements: statements.length > 0 ? [heading('name', place.name), ...statements] : [],
  };
}
