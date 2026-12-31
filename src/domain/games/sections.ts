/** The boxes on a game's Journal tab: their order, which are on the page, and which wait in its More box. */

import { toParts, type Part } from '@/domain/basics/boxes';

/** The parts of a game's Journal tab, what is used most first. Putting one in More never touches what is in it. */
export const sections = {
  goals: 'Goals',
  // Called stops because that is what it holds, and saved arrangements use the name.
  stops: 'Recap',
  // Manuals and guides. They are kept with the links.
  guides: 'Guides',
  journal: 'Journal',
  maps: 'Maps',
  photos: 'Photos',
  status: 'Status',
  rating: 'Progress and rating',
  links: 'Wiki and links',
  details: 'Details',
  controls: 'Controls',
} as const;

export type SectionId = keyof typeof sections;
type Side = 'left' | 'right';
export type Section = Part<SectionId> & {
  /** It waits in More while nothing is in it. Putting it on the page by hand ends that. */
  waits?: boolean;
  /** The column it was dragged to on a wide page. Without one, `sideOf` decides. */
  side?: Side;
};

/** Without anything in them these are only buttons, so they start out waiting in More. */
const canWait = (id: SectionId) => id === 'maps' || id === 'photos';

const everySection = Object.keys(sections) as SectionId[];

/** What a page starts with. The rest is a line in More. */
const views = {
  simple: ['goals', 'stops', 'guides', 'journal'],
  everything: ['goals', 'stops', 'guides', 'journal', 'maps', 'photos'],
} satisfies Record<string, SectionId[]>;

const showing = (ids: readonly SectionId[]) => (id: SectionId) => ids.includes(id);
export const pageViews = {
  simple: { label: 'Simple', shows: showing(views.simple) },
  everything: { label: 'Full', shows: showing(views.everything) },
} as const;

export type PageView = keyof typeof pageViews;

const marked = /^([-~]?)([a-z]+)(?::(left|right))?$/;

/** Reads what `fromSections` wrote, such as "goals,status:left,~maps,-photos". */
function read(saved: string | null): Section[] {
  const waiting = new Set<string>();
  const sides = new Map<string, Side>();
  const plain = saved?.split(',').flatMap((part) => {
    const [, mark, id, side] = marked.exec(part) ?? [];
    if (!id) return [];
    if (mark === '~') waiting.add(id);
    if (side) sides.set(id, side as Side);
    return [mark === '-' ? `-${id}` : id];
  });
  // Controls never had an empty box before there was More, which came with Guides.
  if (plain && !plain.some((part) => part.endsWith('guides'))) waiting.add('controls');
  // What the app got since starts the way a new game has it.
  const isNew = (id: SectionId) => !plain?.some((part) => part.replace('-', '') === id);
  return toParts(plain?.join() ?? null, everySection, pageViews.everything.shows).map(
    ({ id, shown: isOn }) => {
      // Everything written lands in the journal, so that always shows.
      const shown = isOn || id === 'journal';
      const waits = shown && (waiting.has(id) || (isNew(id) && canWait(id)));
      return { id, shown, ...(waits && { waits }), ...(sides.has(id) && { side: sides.get(id) }) };
    },
  );
}

export const fromSections = (list: readonly Section[]): string =>
  list
    .map(({ id, shown, waits, side }) => `${shown ? (waits ? '~' : '') : '-'}${id}${side ? `:${side}` : ''}`)
    .join();

/** An arrangement of the app itself: these in front, and every other part in More. */
export const arrange = (front: readonly SectionId[]): string =>
  fromSections([
    ...front.map((id) => ({ id, shown: true, waits: canWait(id) })),
    ...everySection.filter((id) => !front.includes(id)).map((id) => ({ id, shown: false })),
  ]);

/**
 * How the app itself set up pages before there was More. A game that still has one of these was never
 * arranged by hand, so it gets what took its place. Guides came with More, so nothing saved since is the same.
 */
const before = [
  'goals',
  'stops',
  'maps',
  'journal',
  'photos',
  'links',
  'rating',
  'status',
  'details',
  'controls',
] as const;
/**
 * Writes an order of boxes the way settings keep it. Boxes that came before the player could move them and
 * aren't named go last, so none is lost, and a minus in front means hidden.
 */
const withOlderBoxes = (first: readonly SectionId[], hidden: readonly SectionId[] = []) =>
  [
    ...first,
    ...before.filter((id) => !first.includes(id) && !hidden.includes(id)),
    ...hidden.map((id) => `-${id}`),
  ].join();
const extras: SectionId[] = ['photos', 'links', 'rating'];
export const fronts = {
  simple: views.simple,
  full: views.everything,
  story: ['goals', 'stops', 'journal', 'guides', 'photos', 'maps'],
  detective: ['goals', 'maps', 'journal', 'stops', 'guides', 'photos'],
  completionist: ['goals', 'rating', 'journal', 'maps', 'guides', 'photos'],
  collector: ['status', 'rating', 'details', 'stops', 'journal'],
} satisfies Record<string, SectionId[]>;
const replaced: Record<string, string> = {
  [withOlderBoxes([])]: arrange(fronts.full),
  [withOlderBoxes(['goals', 'stops', 'journal', 'maps'], extras)]: arrange(fronts.simple),
  [before.map((id) => (extras.includes(id) ? `-${id}` : id)).join()]: arrange(fronts.simple),
  [withOlderBoxes(['goals', 'stops', 'journal', 'photos', 'maps', 'rating', 'status', 'links'])]: arrange(
    fronts.story,
  ),
  [withOlderBoxes(['goals', 'maps', 'journal', 'stops', 'photos', 'links', 'status'])]: arrange(
    fronts.detective,
  ),
  [withOlderBoxes(['goals', 'rating', 'journal', 'maps', 'links'])]: arrange(fronts.completionist),
  [withOlderBoxes(['status', 'rating', 'details', 'stops', 'journal'], ['goals', 'maps'])]: arrange(
    fronts.collector,
  ),
};

export const toSections = (saved: string | null): Section[] =>
  read(saved === null ? null : (replaced[saved] ?? saved));

/** Puts one on the page to stay, or in More. */
export const placeSection = (list: readonly Section[], id: SectionId, shown: boolean): Section[] =>
  list.map((section) =>
    section.id === id ? { id, shown, ...(section.side && { side: section.side }) } : section,
  );

/** Splits the parts in those on the page and those in More. */
export function splitSections(list: readonly Section[], isEmpty: (id: SectionId) => boolean) {
  const isWaiting = ({ id, waits }: Section) => Boolean(waits) && isEmpty(id);
  const on = list.filter(({ shown }) => shown);
  return {
    front: on.filter((section) => !isWaiting(section)).map(({ id }) => id),
    // What the player put there comes before what is only empty.
    more: [...list.filter(({ shown }) => !shown), ...on.filter(isWaiting)].map(({ id }) => id),
  };
}

const onLeft: readonly SectionId[] = ['goals', 'stops', 'journal'];
/** Writing is left on a wide page, and what one looks at while writing is right. */
export const sideOf = ({ id, side }: Pick<Section, 'id' | 'side'>): Side =>
  side ?? (onLeft.includes(id) ? 'left' : 'right');

/** The arrangement of a view, in its usual order. */
export const applyView = (view: PageView): Section[] => read(arrange(views[view]));

/** Null when the player has made it their own. */
export const viewOf = (list: readonly Section[]): PageView | null =>
  (Object.keys(pageViews) as PageView[]).find((view) => fromSections(list) === arrange(views[view])) ?? null;
