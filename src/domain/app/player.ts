/** The pixel player: how they look, their level and their badges. */

type Part<Id extends string> = { id: Id; name: string; /** The level that unlocks it. */ level?: number };
const part = <const Id extends string>(parts: readonly Part<Id>[]) => parts;

// The IDs are saved in the journal, so never rename one. Names can change.
export const outfitParts = part([
  { id: 'none', name: 'None' },
  { id: 'farmer', name: 'Farmer' },
  { id: 'chef', name: 'Chef' },
  { id: 'sleuth', name: 'Sleuth' },
  { id: 'miner', name: 'Miner' },
  { id: 'ninja', name: 'Ninja' },
  { id: 'pirate', name: 'Pirate' },
  { id: 'racer', name: 'Racer', level: 2 },
  { id: 'wizard', name: 'Wizard', level: 3 },
  { id: 'diver', name: 'Diver', level: 4 },
  { id: 'knight', name: 'Knight', level: 5 },
  { id: 'astro', name: 'Astro', level: 6 },
  { id: 'royal', name: 'Royal', level: 8 },
]);
export const hairParts = part([
  { id: 'none', name: 'None' },
  { id: 'short', name: 'Short' },
  { id: 'spiky', name: 'Spiky' },
  { id: 'bob', name: 'Bob' },
  { id: 'long', name: 'Long' },
  { id: 'curly', name: 'Curly' },
  { id: 'buns', name: 'Buns' },
]);
export const hatParts = part([
  { id: 'none', name: 'None' },
  { id: 'cap', name: 'Cap' },
  { id: 'beanie', name: 'Beanie' },
  { id: 'headset', name: 'Headset' },
  { id: 'leaf', name: 'Leaf' },
  { id: 'wizard', name: 'Wizard', level: 3 },
  { id: 'crown', name: 'Crown', level: 5 },
]);
export const clothesParts = part([
  { id: 'none', name: 'None' },
  { id: 'tee', name: 'T-shirt' },
  { id: 'stripes', name: 'Stripes' },
  { id: 'scarf', name: 'Scarf' },
  { id: 'overalls', name: 'Overalls' },
  { id: 'cape', name: 'Cape', level: 4 },
]);
export const heldParts = part([
  { id: 'none', name: 'Nothing' },
  { id: 'mug', name: 'Mug' },
  { id: 'flower', name: 'Flower' },
  { id: 'lantern', name: 'Lantern', level: 2 },
  { id: 'sword', name: 'Sword', level: 7 },
]);

export type OutfitId = (typeof outfitParts)[number]['id'];
export type HairId = (typeof hairParts)[number]['id'];
export type HatId = (typeof hatParts)[number]['id'];
export type ClothesId = (typeof clothesParts)[number]['id'];
export type HeldId = (typeof heldParts)[number]['id'];

type Color = { name: string; color: string };
// Saved by their place in the list, so add new ones at the end.
export const bodyColors: readonly Color[] = [
  { name: 'White', color: '#fffdf8' },
  { name: 'Light', color: '#f4cda6' },
  { name: 'Tan', color: '#d79c6c' },
  { name: 'Brown', color: '#a4693f' },
  { name: 'Dark brown', color: '#7f5339' },
  { name: 'Lilac', color: '#c9c4ee' },
  { name: 'Mint', color: '#b5e0c4' },
  { name: 'Sky', color: '#a9d3ee' },
];
export const hairColors: readonly Color[] = [
  { name: 'Black', color: '#3a2c33' },
  { name: 'Brown', color: '#7a4a2b' },
  { name: 'Ginger', color: '#cf7f36' },
  { name: 'Blond', color: '#efc860' },
  { name: 'Silver', color: '#d9dde6' },
  { name: 'Pink', color: '#d65f72' },
  { name: 'Blue', color: '#5f86d8' },
  { name: 'Purple', color: '#9067c6' },
];
export const clothColors: readonly Color[] = [
  { name: 'Red', color: '#d8574a' },
  { name: 'Orange', color: '#e8933a' },
  { name: 'Yellow', color: '#efc545' },
  { name: 'Green', color: '#5fae62' },
  { name: 'Teal', color: '#3fa3a8' },
  { name: 'Blue', color: '#4f7fd0' },
  { name: 'Purple', color: '#8a63c4' },
  { name: 'Pink', color: '#e58bb0' },
];

export type Look = {
  /** Covers hat and clothes, which come back when it is taken off. */
  outfit: OutfitId;
  body: number;
  hair: HairId;
  hairColor: number;
  hat: HatId;
  clothes: ClothesId;
  /** Of the hat and the clothes. */
  color: number;
  held: HeldId;
};

export const firstLook: Look = {
  outfit: 'none',
  body: 0,
  hair: 'none',
  hairColor: 1,
  hat: 'none',
  clothes: 'tee',
  color: 4,
  held: 'none',
};

const idIn = <Id extends string>(parts: readonly Part<Id>[], value: unknown, otherwise: Id): Id =>
  parts.find(({ id }) => id === value)?.id ?? otherwise;
const colorIn = (colors: readonly Color[], value: unknown, otherwise: number) =>
  typeof value === 'number' && value in colors ? value : otherwise;

/** Reads a saved look. Anything this version doesn't know is left as it was at first. */
export function toLook(saved: string | null): Look {
  let found: Partial<Record<keyof Look, unknown>> = {};
  try {
    found = (JSON.parse(saved ?? '{}') as typeof found | null) ?? {};
  } catch {
    // Then it is the first one.
  }
  return {
    outfit: idIn(outfitParts, found.outfit, firstLook.outfit),
    body: colorIn(bodyColors, found.body, firstLook.body),
    hair: idIn(hairParts, found.hair, firstLook.hair),
    hairColor: colorIn(hairColors, found.hairColor, firstLook.hairColor),
    hat: idIn(hatParts, found.hat, firstLook.hat),
    clothes: idIn(clothesParts, found.clothes, firstLook.clothes),
    color: colorIn(clothColors, found.color, firstLook.color),
    held: idIn(heldParts, found.held, firstLook.held),
  };
}

export const isOpenAt = ({ level: needs = 1 }: { level?: number }, level: number) => needs <= level;

/** Any look with what is unlocked. A whole outfit comes up now and then. */
export function surpriseLook(level: number, roll: () => number = Math.random): Look {
  const pick = <T>(list: readonly T[]): T =>
    list[Math.min(list.length - 1, Math.floor(roll() * list.length))];
  const one = <Id extends string>(parts: readonly Part<Id>[]) =>
    pick(parts.filter((option) => isOpenAt(option, level))).id;
  const dressed = clothesParts.filter(({ id }) => id !== 'none');
  return {
    outfit: roll() < 0.35 ? one(outfitParts) : 'none',
    body: Math.floor(roll() * bodyColors.length) % bodyColors.length,
    hair: one(hairParts),
    hairColor: Math.floor(roll() * hairColors.length) % hairColors.length,
    hat: roll() < 0.5 ? one(hatParts) : 'none',
    clothes: one(dressed),
    color: Math.floor(roll() * clothColors.length) % clothColors.length,
    held: roll() < 0.3 ? one(heldParts) : 'none',
  };
}

/** What a level brings, such as "Racer outfit". */
export function unlockedAt(level: number): string[] {
  const at = (parts: readonly Part<string>[], kind: string) =>
    parts
      .filter((option) => option.level === level)
      .map(({ id, name }) => (id === 'crown' ? name : `${name}${kind}`));
  return [
    ...at(outfitParts, ' outfit'),
    ...at(hatParts, ' hat'),
    ...at(clothesParts, ''),
    ...at(heldParts, ''),
  ];
}

/**
 * Finished games. `before` ones were finished before they were added, or came in as a list, so nobody
 * knows when. They are a head start and not a climb.
 */
export type Finished = { played: number; before: number };
/** As many old games as it takes to reach level 5. */
export const headStart = 10;
export const countFinished = ({ played, before }: Finished) => played + Math.min(before, headStart);

/** Games it takes to get from one level to the next: 1, 2, 3, 4, and 5 from then on. */
const stepOf = (level: number) => Math.min(level, 5);

/**
 * The level that so many finished things make, and how far into it the player is. Every level needs its own
 * number of them, so this climbs one step at a time and takes the price of each off.
 */
export function levelFor(finished: number) {
  let level = 1;
  let into = finished;
  while (into >= stepOf(level)) into -= stepOf(level++);
  return { level, into, of: stepOf(level) };
}

export function describeNext(finished: number) {
  const { level, into, of } = levelFor(finished);
  return `${of - into} more ${of - into === 1 ? 'game' : 'games'} to level ${level + 1}`;
}

/** What the journal says about each badge. Only counts, so no badge can give a story away. */
export type BadgeFacts = {
  finished: number;
  fromHold: number;
  twice: number;
  genres: number;
  daysAway: number;
  drawnMaps: number;
  solved: number;
  characters: number;
  rated: number;
};

type Badge = {
  id: string;
  name: string;
  how: string;
  /** Drawn from `assets/pixel-emoji`. */
  icon: string;
  color: 'playing' | 'onHold' | 'beaten' | 'favorite' | 'upNext' | 'dropped';
  isEarned: (facts: BadgeFacts) => boolean;
};

/** Never one with a deadline, for a streak, or for writing a lot in one day. The IDs are saved. */
export const badges: readonly Badge[] = [
  {
    id: 'firstFinish',
    name: 'First finish',
    how: 'Finish a game',
    icon: '🏁',
    color: 'playing',
    isEarned: ({ finished }) => finished >= 1,
  },
  {
    id: 'secondWind',
    name: 'Second wind',
    how: 'Finish a game that was on hold',
    icon: '🔥',
    color: 'onHold',
    isEarned: ({ fromHold }) => fromHold >= 1,
  },
  {
    id: 'longTime',
    name: 'Long time no see',
    how: 'Play a game again after 6 months away',
    icon: '⏳',
    color: 'upNext',
    isEarned: ({ daysAway }) => daysAway >= 182,
  },
  {
    id: 'cartographer',
    name: 'Cartographer',
    how: 'Draw a map',
    icon: '🧭',
    color: 'beaten',
    isEarned: ({ drawnMaps }) => drawnMaps >= 1,
  },
  {
    id: 'caseClosed',
    name: 'Case closed',
    how: 'Solve 10 mysteries',
    icon: '🔍',
    color: 'favorite',
    isEarned: ({ solved }) => solved >= 10,
  },
  {
    id: 'mixedBag',
    name: 'Mixed bag',
    how: 'Finish games of 5 genres',
    icon: '🎲',
    color: 'dropped',
    isEarned: ({ genres }) => genres >= 5,
  },
  {
    id: 'whosWho',
    name: 'Who’s who',
    how: 'Add 20 characters',
    icon: '👥',
    color: 'upNext',
    isEarned: ({ characters }) => characters >= 20,
  },
  {
    id: 'critic',
    name: 'Critic',
    how: 'Rate 10 games',
    icon: '⭐',
    color: 'favorite',
    isEarned: ({ rated }) => rated >= 10,
  },
  {
    id: 'encore',
    name: 'Encore',
    how: 'Finish the same game twice',
    icon: '🔁',
    color: 'beaten',
    isEarned: ({ twice }) => twice >= 1,
  },
];

/** What the Player tab shows. */
export type PlayerRecord = { finished: Finished; look: Look; earned: string[] };
