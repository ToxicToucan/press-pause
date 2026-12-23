/** The parts of a game's page a player can hide or move. Hiding one never touches what is in it. */
export const sections = {
  // Called stops because that is what it holds, and saved arrangements use the name.
  stops: 'Recap',
  journal: 'Journal',
  places: 'Places',
  people: 'Characters',
  finds: 'Codes, items and puzzles',
  photos: 'Photos',
  links: 'Wiki and guides',
  rating: 'Progress and rating',
  status: 'Status',
} as const;

export type SectionId = keyof typeof sections;
export type Section = { id: SectionId; shown: boolean };

const everySection = Object.keys(sections) as SectionId[];

/** Notes, stopping points and status are enough to keep a journal. */
const simple: readonly SectionId[] = ['journal', 'stops', 'status'];

export const pageViews = {
  simple: { label: 'Simple', shows: (id: SectionId) => simple.includes(id) },
  everything: { label: 'Everything', shows: () => true },
} as const;

export type PageView = keyof typeof pageViews;

/**
 * Reads what `fromSections` wrote, such as "journal,status,-people". Names it doesn't know are
 * dropped. Parts added to the app since go after the part they follow by default, and they show,
 * so nothing goes missing unseen. Simple stays simple.
 */
export function toSections(saved: string | null): Section[] {
  const listed = new Map<SectionId, Section>();
  for (const part of saved?.split(',') ?? []) {
    const id = part.replace(/^-/, '') as SectionId;
    if (everySection.includes(id) && !listed.has(id)) {
      listed.set(id, { id, shown: id === 'journal' || !part.startsWith('-') });
    }
  }
  const list = [...listed.values()];
  const isSimple = simple.every((id) => listed.has(id)) && viewOf(list) === 'simple';
  for (const [index, id] of everySection.entries()) {
    if (listed.has(id)) continue;
    const before = list.findIndex((part) => part.id === everySection[index - 1]);
    list.splice(before + 1, 0, { id, shown: !isSimple || pageViews.simple.shows(id) });
  }
  return list;
}

export const fromSections = (list: readonly Section[]): string =>
  list.map(({ id, shown }) => (shown ? id : `-${id}`)).join(',');

/** Shows what the view has and keeps the order. */
export const applyView = (list: readonly Section[], view: PageView): Section[] =>
  list.map(({ id }) => ({ id, shown: pageViews[view].shows(id) }));

/** Null when the player has picked their own mix. */
export const viewOf = (list: readonly Section[]): PageView | null =>
  (Object.keys(pageViews) as PageView[]).find((view) =>
    list.every(({ id, shown }) => shown === pageViews[view].shows(id)),
  ) ?? null;
