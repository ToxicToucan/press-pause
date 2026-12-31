/** Which parts of a thing can be hidden, and what shows in their place. */

import type { Connection } from '@/domain/world/connection';
import { ValidationError } from '@/domain/basics/errors';
import type { GameMap } from '@/domain/maps/map';
import type { Person } from '@/domain/world/person';
import type { GamePhoto } from '@/domain/pictures/photo';
import type { Place } from '@/domain/world/place';
import type { Session } from '@/domain/sessions/session';

import { blankAchievement, type Achievement } from './achievement';
import { blankEvent, type GameEvent } from './event';
import type { Entry } from './entry';
import type { Link } from './link';

/**
 * What the player can hide, part by part. Hidden parts are taken out in
 * src/storage, before anything reaches a screen, so a page can't leak them.
 */
export const hideableParts = {
  entry: {
    text: 'What it says',
    details: 'Notes',
    needs: 'What it needs',
    clues: 'Facts, clues and theories',
    solution: 'How it turned out',
    type: 'What kind of thing it is',
    steps: 'Steps, and to-dos that come at a number',
    target: 'What it counts, and the total',
    place: 'Place',
    people: 'Who it’s about',
    links: 'The notes it’s linked to',
    drawings: 'Drawings',
  },
  person: {
    name: 'Names',
    portrait: 'Portrait',
    description: 'What they look like',
    status: 'Status',
    affiliation: 'Side',
    place: 'Where to find them',
    met: 'First met and last seen',
    groups: 'Groups',
    connections: 'Who they’re connected to',
    notes: 'Notes',
  },
  place: { name: 'Name', notes: 'Notes' },
  session: {
    place: 'Where you stopped',
    doing: 'What you were doing',
    nextStep: 'What’s next',
    accomplished: 'What you got done',
    notes: 'Notes',
    saveSlot: 'Which save',
  },
  photo: { picture: 'The picture', description: 'What it shows' },
  map: { picture: 'The map and its pins', name: 'Name' },
  connection: {
    all: 'That they’re connected at all',
    label: 'What it is',
    notes: 'Notes',
    entries: 'What shows it',
  },
  achievement: { title: 'Name', icon: 'Icon', notes: 'Notes', entry: 'The to-do it goes with' },
  event: { title: 'What happened', icon: 'Icon', date: 'When it was in the story', notes: 'Notes' },
  link: { url: 'The address', label: 'The name' },
} as const satisfies Record<string, Record<string, string>>;

export type HideableKind = keyof typeof hideableParts;

export type HideableRecords = {
  entry: Entry;
  person: Person;
  place: Place;
  session: Session;
  photo: GamePhoto;
  map: GameMap;
  connection: Connection;
  achievement: Achievement;
  event: GameEvent;
  link: Link;
};

export type HiddenParts = {
  parts: string[];
  /** The player's own harmless name for it. */
  label: string | null;
};

export const partNames = (kind: HideableKind, parts: string[]): string[] => {
  const names: Record<string, string> = hideableParts[kind];
  return parts.filter((part) => part in names).map((part) => names[part]);
};

/** Saved as words with spaces between them. Parts this version doesn't know are left alone. */
export const toParts = (saved: string): string[] => saved.split(' ').filter(Boolean);

/**
 * Checks what the player wants to hide. Only parts that this kind of thing has are kept, in the app's own
 * order.
 */
export function parseHidden(kind: HideableKind, { parts, label }: HiddenParts): HiddenParts {
  const text = label?.trim() || null;
  if (text && Array.from(text).length > 100) {
    throw new ValidationError('Keep the name under 100 characters.');
  }
  return { parts: Object.keys(hideableParts[kind]).filter((part) => parts.includes(part)), label: text };
}

const fallback = {
  note: 'Hidden note',
  todo: 'Hidden to-do',
  discovery: 'Hidden note',
  person: 'Hidden character',
  group: 'Hidden group',
  place: 'Hidden place',
  session: 'Hidden stopping point',
  map: 'Hidden map',
  connection: 'Hidden connection',
  achievement: 'Hidden achievement',
  event: 'Hidden event',
  link: 'Hidden link',
};

/** What shows in place of a hidden name. */
export const nameWhenHidden = (what: keyof typeof fallback, label: string | null) => label ?? fallback[what];

type Hide<K extends HideableKind> = (
  record: HideableRecords[K],
  hides: (part: keyof (typeof hideableParts)[K]) => boolean,
  label: string | null,
) => HideableRecords[K];

const hiders: { [K in HideableKind]: Hide<K> } = {
  entry: (entry, hides, label) => ({
    ...entry,
    ...(hides('text') && {
      text: nameWhenHidden(entry.kind, label),
      originalText: nameWhenHidden(entry.kind, label),
      aliases: [],
    }),
    ...(hides('details') && { details: null }),
    ...(hides('needs') && { needs: null }),
    ...(hides('needs') && entry.kind === 'discovery' && { discoveryIds: [] }),
    ...(hides('clues') && { clues: [] }),
    ...(hides('solution') && { solution: null }),
    ...(hides('type') && { discoveryType: null }),
    ...(hides('steps') && { steps: [] }),
    // What to do at a count can say what is counted.
    ...((hides('steps') || hides('target')) && {
      reminders: entry.reminders.map((reminder) => ({ ...reminder, text: null })),
    }),
    ...(hides('target') && { counter: { ...entry.counter, target: null, unit: null } }),
    ...(hides('place') && { place: null, placeId: null, otherPlaceIds: [] }),
    ...(hides('people') && { personIds: [] }),
    ...(hides('links') && { sourceId: null, discoveryIds: [] }),
  }),
  person: (person, hides, label) => ({
    ...person,
    ...(hides('name') && {
      name: nameWhenHidden(person.kind, label),
      officialName: null,
      aliases: [],
    }),
    ...(hides('portrait') && { portrait: null }),
    ...(hides('description') && { description: null }),
    ...(hides('status') && { status: null }),
    ...(hides('affiliation') && { affiliation: null }),
    ...(hides('place') && { placeId: null }),
    ...(hides('met') && { firstMet: null, lastSeen: null }),
    ...(hides('groups') && { groupIds: [], formerGroupIds: [] }),
    ...(hides('notes') && { notes: null }),
  }),
  place: (place, hides, label) => ({
    ...place,
    ...(hides('name') && { name: nameWhenHidden('place', label), aliases: [] }),
    ...(hides('notes') && { notes: null }),
  }),
  session: (session, hides) => ({
    ...session,
    ...(hides('place') && { place: null }),
    ...(hides('doing') && { doing: null }),
    ...(hides('nextStep') && { nextStep: null, nextTodoId: null }),
    ...(hides('accomplished') && { accomplished: null }),
    ...(hides('notes') && { notes: null }),
    ...(hides('saveSlot') && { saveSlot: null }),
  }),
  photo: (photo, hides, label) => ({
    ...photo,
    ...(hides('picture') && { pictureId: '' }),
    ...(hides('description') && { description: label }),
  }),
  map: (map, hides, label) => ({
    ...map,
    ...(hides('picture') && {
      pictureId: '',
      canvas: null,
      drawing: null,
      fog: null,
      pins: [],
      here: null,
      north: 0,
      turn: 0,
      offLayers: [],
    }),
    ...(hides('name') && { name: nameWhenHidden('map', label) }),
  }),
  connection: (connection, hides, label) => ({
    ...connection,
    ...(hides('all') && { fromId: '', toId: '' }),
    // The color, the arrow and the kind of line say what it is as well.
    ...((hides('all') || hides('label')) && {
      kind: 'other',
      label: nameWhenHidden('connection', label),
      points: false,
      certainty: 'known',
      isOver: false,
      color: null,
    }),
    ...((hides('all') || hides('notes')) && { notes: null }),
    ...((hides('all') || hides('entries')) && { entryIds: [] }),
  }),
  achievement: (achievement, hides, label) => ({
    ...achievement,
    ...(hides('title') && { title: nameWhenHidden('achievement', label) }),
    ...(hides('icon') && { icon: blankAchievement.icon }),
    ...(hides('notes') && { notes: null }),
    ...(hides('entry') && { entryId: null }),
  }),
  // A real day says nothing about the story, and the timeline couldn't show it without one.
  event: (event, hides, label) => ({
    ...event,
    ...(hides('title') && { title: nameWhenHidden('event', label) }),
    ...(hides('icon') && { icon: blankEvent.icon }),
    ...(hides('date') && { storyDate: null }),
    ...(hides('notes') && { notes: null }),
  }),
  link: (link, hides, label) => ({
    ...link,
    ...(hides('url') && { url: '', start: null, language: null, place: null }),
    // A page's name comes from its address, so hiding the address leaves nothing to call it.
    ...((hides('label') || (hides('url') && !link.label)) && { label: nameWhenHidden('link', label) }),
  }),
};

/** The record with its hidden parts taken out. */
export function hide<K extends HideableKind>(
  kind: K,
  record: HideableRecords[K],
  hidden: HiddenParts | undefined,
): HideableRecords[K] {
  if (!hidden || hidden.parts.length === 0) return record;
  const shown = hiders[kind](record, (part) => hidden.parts.includes(part as string), hidden.label);
  return { ...shown, hidden: hidden.parts };
}

/** The parts that say what something is. While one is hidden nothing about it leaves the app, as in every export. */
const namingParts = ['text', 'name', 'title', 'label', 'all'];
export const staysInApp = ({ hidden }: { hidden: string[] }) =>
  hidden.some((part) => namingParts.includes(part));
