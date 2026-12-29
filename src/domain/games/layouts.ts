/** The ways a game's page can be set up, such as Simple and Full. A new one is an entry in the list. */

import type { Game, Genre } from './game';
import { fromSections, pageViews, sections, toSections, type Section, type SectionId } from './sections';
import {
  countTabs,
  fromTabChoices,
  isTab,
  isTabOn,
  startsWith,
  tabIds,
  toTabChoices,
  toTabOrder,
  type TabId,
} from './tabs';

/** A way to set up a game's page: which boxes it has, in what order, and the tabs it starts with. */
export type Layout = {
  name: string;
  about: string;
  /** As a game keeps them, see toSections. Null follows the arrangement for every game. */
  sections: string | null;
  /** The tabs in order, as `startsWith` reads them. Null leaves them to the genre. */
  startingTabs: string | null;
};

/** What a layout changes on a game. */
export type GameLook = Pick<Game, 'sections' | 'tabs' | 'tabOrder' | 'startingTabs'>;

/** A look that leaves everything as it was before there were layouts. */
export const plainLook: GameLook = {
  sections: null,
  tabs: null,
  tabOrder: null,
  startingTabs: null,
};

const everyPart = Object.keys(sections) as SectionId[];

/** Lists what comes first. Every other part follows in the usual order, or is hidden. */
const arrange = (first: SectionId[], hidden: SectionId[] = []) =>
  fromSections([
    ...[...first, ...everyPart.filter((id) => !first.includes(id) && !hidden.includes(id))].map((id) => ({
      id,
      shown: true,
    })),
    ...hidden.map((id) => ({ id, shown: false })),
  ]);

/** `genre` adds the tabs a genre has besides the usual ones. */
const start = (...tabs: (TabId | 'genre')[]) => tabs.join();

/** The names of Simple and Full come from the same place as on Arrange the page. */
const builtIn = {
  simple: {
    name: pageViews.simple.label,
    about: 'Where you stopped, and room to write',
    sections: arrange(['goals', 'stops', 'journal', 'maps', 'guides'], ['photos', 'links', 'rating']),
    startingTabs: start('notes'),
  },
  full: {
    name: pageViews.everything.label,
    about: 'Every box, and tabs that fit the genre',
    sections: arrange([]),
    startingTabs: null,
  },
  story: {
    name: 'Story',
    about: 'Characters first. Good for long RPGs',
    sections: arrange(['goals', 'stops', 'journal', 'photos', 'maps', 'rating', 'status', 'links']),
    startingTabs: start('person', 'notes', 'place', 'mystery', 'genre'),
  },
  detective: {
    name: 'Detective',
    about: 'Maps, clues and codes first',
    sections: arrange(['goals', 'maps', 'journal', 'stops', 'guides', 'photos', 'links', 'status']),
    startingTabs: start('mystery', 'place', 'person', 'code', 'item', 'puzzle', 'notes', 'genre'),
  },
  completionist: {
    name: 'Completionist',
    about: 'Progress, achievements and items first',
    sections: arrange(['goals', 'rating', 'journal', 'maps', 'guides', 'links']),
    startingTabs: start('achievement', 'item', 'place', 'mystery', 'notes', 'genre'),
  },
  collector: {
    name: 'Collector',
    about: 'Status, stars and details. Little writing',
    sections: arrange(['status', 'rating', 'details', 'stops', 'journal'], ['goals', 'maps']),
    startingTabs: start('notes'),
  },
} satisfies Record<string, Layout>;

/** What a game gets when nobody picked anything: the arrangement for every game, tabs by genre. */
const likeOthers: Layout = {
  name: 'Like your other games',
  about: 'The way you arranged every game',
  sections: null,
  startingTabs: null,
};

/** Shown without a tap on More layouts. */
const firstOnes = ['others', 'simple', 'full'];

export type LayoutChoice = Layout & {
  id: string;
  isFirst: boolean;
  isOwn: boolean;
};

/** One the player made is found by its name, which no other has. */
const ownId = (name: string) => `own:${name}`;

/** Every layout there is, in the order they show. `shared` is the arrangement for every game. */
export function layoutChoices(shared: readonly Section[], own: readonly Layout[]): LayoutChoice[] {
  const all: [string, Layout][] = Object.entries(builtIn);
  // While that is the same as Full, it would only be a second name for it.
  if (fromSections(shared) !== builtIn.full.sections) all.unshift(['others', likeOthers]);
  return [
    ...all.map(([id, layout]) => ({
      ...layout,
      id,
      isFirst: firstOnes.includes(id),
      isOwn: false,
    })),
    ...own.map((layout) => ({
      ...layout,
      id: ownId(layout.name),
      isFirst: false,
      isOwn: true,
    })),
  ];
}

/** The one for new games. Without a choice, or when it is gone, they start as they always did. */
export const startingLayout = (choices: readonly LayoutChoice[], saved: string | null): LayoutChoice =>
  choices.find(({ id }) => id === saved) ??
  choices.find(({ id }) => id === 'others') ??
  choices.find(({ id }) => id === 'full')!;

const listed = (startingTabs: string | null) => (startingTabs?.split(',') ?? []).filter((id) => isTab(id));

/** Journal, the tabs of the layout, the other built-in ones, and the player's own. Null is the usual order. */
const orderOf = ({ startingTabs }: Pick<Layout, 'startingTabs'>, own: readonly string[]) => {
  if (startingTabs === null) return null;
  const first: string[] = ['journal', ...listed(startingTabs)];
  return [...first, ...tabIds.filter((id) => !first.includes(id)), ...own].join();
};

/**
 * What a game gets from a layout. Tabs the player turned off stay off, unless the layout has them. What
 * has something in it shows anyway, so nothing goes missing.
 */
export function applyLayout(
  layout: Layout,
  {
    shared,
    genre,
    game,
    own = [],
  }: {
    shared: readonly Section[];
    genre: Genre | null;
    /** A game that is there already, and the IDs of the tabs the player made in it. */
    game?: GameLook;
    own?: readonly string[];
  },
): GameLook {
  const { startingTabs } = layout;
  const kept = Object.entries(toTabChoices(game?.tabs ?? null)).filter(
    ([id, on]) =>
      id === 'script' || (!on && id !== 'misc' && isTab(id) && !startsWith(genre, startingTabs).includes(id)),
  );
  return {
    sections: layout.sections === fromSections(shared) ? null : layout.sections,
    startingTabs,
    tabOrder: orderOf(layout, own),
    tabs: fromTabChoices(Object.fromEntries(kept)),
  };
}

/** Whether a game still looks the way the layout made it. */
function isLike(game: GameLook, layout: Layout, genre: Genre | null, shared: readonly Section[]): boolean {
  const boxes = (saved: string | null) =>
    saved === null ? fromSections(shared) : fromSections(toSections(saved));
  const order = (saved: string | null) =>
    toTabOrder(saved, [])
      .map(({ id }) => id)
      .join();
  const starting = startsWith(genre, layout.startingTabs);
  const turned = Object.entries(toTabChoices(game.tabs)).some(
    ([id, on]) => id !== 'script' && isTab(id) && starting.includes(id) !== on,
  );
  return (
    boxes(game.sections) === boxes(layout.sections) &&
    game.startingTabs === layout.startingTabs &&
    order(game.tabOrder) === order(orderOf(layout, [])) &&
    !turned
  );
}

/** The layout a game has now, or null when the player changed something since. */
export const layoutOf = (
  game: GameLook & Pick<Game, 'genre'>,
  choices: readonly LayoutChoice[],
  shared: readonly Section[],
): LayoutChoice | null => choices.find((layout) => isLike(game, layout, game.genre, shared)) ?? null;

/** Makes a layout of how a game's page is now. Tabs that are only there for what is in them stay out. */
export function layoutFrom(
  name: string,
  game: GameLook & Pick<Game, 'genre'>,
  shared: readonly Section[],
): Layout {
  const choices = toTabChoices(game.tabs);
  const empty = countTabs([], 0, 0, 0);
  const on = toTabOrder(game.tabOrder, [])
    .map(({ id }) => id)
    .filter((id) => isTab(id))
    .filter((id) => id !== 'journal' && isTabOn(id, game.genre, choices, empty, false, game.startingTabs));
  return {
    name: name.trim(),
    about: 'Your own',
    sections: game.sections ?? fromSections(shared),
    startingTabs: on.join(),
  };
}

export const longestLayoutName = 24;

/** What the player saved. Anything that can't be read is left out. */
export function readOwnLayouts(saved: string | null): Layout[] {
  let list: unknown;
  try {
    list = JSON.parse(saved ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.flatMap((one: Partial<Record<keyof Layout, unknown>> | null) =>
    typeof one?.name === 'string' && typeof one.sections === 'string' && typeof one.startingTabs === 'string'
      ? {
          name: one.name,
          about: 'Your own',
          sections: one.sections,
          startingTabs: one.startingTabs,
        }
      : [],
  );
}

export const writeOwnLayouts = (layouts: readonly Layout[]): string =>
  JSON.stringify(
    layouts.map(({ name, ...layout }) => ({
      name,
      sections: layout.sections,
      startingTabs: layout.startingTabs,
    })),
  );

/** Two with one name could not be told apart. */
export const isLayoutNameTaken = (name: string, choices: readonly LayoutChoice[]) =>
  choices.some((other) => other.name.toLowerCase() === name.trim().toLowerCase());
