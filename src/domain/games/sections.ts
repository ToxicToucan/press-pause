/** The boxes on a game's Journal tab, their order, and which are hidden. */

import { fromParts, toParts, type Part } from '@/domain/basics/boxes';

/** The parts of a game's Journal tab a player can hide or move. Hiding one never touches what is in it. */
export const sections = {
  goals: 'Goals',
  // Called stops because that is what it holds, and saved arrangements use the name.
  stops: 'Recap',
  // Shut until the game has a map or a place.
  maps: 'Maps',
  journal: 'Journal',
  photos: 'Photos',
  // Manuals and guides. They are kept with the links.
  guides: 'Guides',
  links: 'Wiki and links',
  rating: 'Progress and rating',
  status: 'Status',
  details: 'Details',
  // Last, and shut until the player opens it.
  controls: 'Controls',
} as const;

export type SectionId = keyof typeof sections;
export type Section = Part<SectionId>;

const everySection = Object.keys(sections) as SectionId[];

/**
 * Goals, notes, stopping points and status are enough to keep a journal. Details has Edit and Delete, and
 * Controls is only there once the player wrote some.
 */
const simple: readonly SectionId[] = [
  'goals',
  'journal',
  'stops',
  'maps',
  'guides',
  'controls',
  'status',
  'details',
];
/** Arrangements from before these could move, or were there, don't have them. */
const newer: readonly SectionId[] = ['goals', 'maps', 'controls', 'details', 'guides'];

export const pageViews = {
  simple: { label: 'Simple', shows: (id: SectionId) => simple.includes(id) },
  everything: { label: 'Full', shows: () => true },
} as const;

export type PageView = keyof typeof pageViews;

/**
 * Everything written lands in the journal, so that always shows. Simple stays simple when the app gets a new part. Otherwise it shows, so nothing goes missing unseen.
 */
export const toSections = (saved: string | null): Section[] =>
  toParts(saved, everySection, (id, listed) => {
    const isSimple =
      simple.every((part) => newer.includes(part) || listed.some((other) => other.id === part)) &&
      viewOf(listed) === 'simple';
    return !isSimple || pageViews.simple.shows(id);
  }).map((section) => (section.id === 'journal' ? { ...section, shown: true } : section));

export const fromSections = fromParts;

/** Shows what the view has and keeps the order. */
export const applyView = (list: readonly Section[], view: PageView): Section[] =>
  list.map(({ id }) => ({ id, shown: pageViews[view].shows(id) }));

/** Null when the player has picked their own mix. */
export const viewOf = (list: readonly Section[]): PageView | null =>
  (Object.keys(pageViews) as PageView[]).find((view) =>
    list.every(({ id, shown }) => shown === pageViews[view].shows(id)),
  ) ?? null;
