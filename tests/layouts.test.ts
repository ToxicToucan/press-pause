import type { Game } from '@/domain/games/game';
import {
  applyLayout,
  layoutChoices,
  layoutFrom,
  layoutOf,
  plainLook,
  readOwnLayouts,
  startingLayout,
  writeOwnLayouts,
} from '@/domain/games/layouts';
import { applyView, fromSections, sections, toSections, viewOf } from '@/domain/games/sections';
import { countTabs, isTabOn, tabIds, toTabChoices, toTabOrder } from '@/domain/games/tabs';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const shared = toSections(null);
const choices = layoutChoices(shared, []);
const layout = (id: string) => choices.find((one) => one.id === id)!;
const nothing = countTabs([], 0, 0, 0);
const tabsOf = (
  { genre, tabs, tabOrder, startingTabs }: Pick<Game, 'genre' | 'tabs' | 'tabOrder' | 'startingTabs'>,
  counts = nothing,
) =>
  toTabOrder(tabOrder, [])
    .map(({ id }) => id as (typeof tabIds)[number])
    .filter((id) => isTabOn(id, genre, toTabChoices(tabs), counts, false, startingTabs));

it('shows Simple and Full first, and every layout has all parts of the page', () => {
  expect(choices.filter(({ isFirst }) => isFirst).map(({ name }) => name)).toEqual(['Simple', 'Full']);
  for (const { sections: saved } of choices) {
    expect(toSections(saved)).toHaveLength(Object.keys(sections).length);
    expect(fromSections(toSections(saved))).toBe(saved);
  }
  // The same Simple as on Arrange the page.
  expect(viewOf(toSections(layout('simple').sections))).toBe('simple');
});

it('leaves a game as it always was with Full', () => {
  expect(applyLayout(layout('full'), { shared, genre: 'rpg' })).toEqual(plainLook);
  expect(startingLayout(choices, null).id).toBe('full');
  expect(startingLayout(choices, 'own:Gone').id).toBe('full');
});

it('puts the tabs of a layout first and adds what the genre has', () => {
  const rpg = {
    genre: 'rpg' as const,
    ...applyLayout(layout('story'), { shared, genre: 'rpg' }),
  };
  expect(tabsOf(rpg)).toEqual(['journal', 'person', 'notes', 'place', 'mystery', 'power']);
  const simple = {
    genre: 'rpg' as const,
    ...applyLayout(layout('simple'), { shared, genre: 'rpg' }),
  };
  expect(tabsOf(simple)).toEqual(['journal', 'notes']);
  // Something in it is reason enough to show a tab.
  expect(tabsOf(simple, { ...nothing, code: 1 })).toEqual(['journal', 'notes', 'code']);
});

it('keeps a tab off that the player turned off, unless the layout is about it', () => {
  const game = { ...plainLook, tabs: 'power,-item,-code,-script' };
  const story = applyLayout(layout('story'), { shared, genre: null, game });
  expect(toTabChoices(story.tabs)).toEqual({
    item: false,
    code: false,
    script: false,
  });
  const detective = applyLayout(layout('detective'), {
    shared,
    genre: null,
    game,
  });
  expect(toTabChoices(detective.tabs)).toEqual({ script: false });
});

it('puts tabs the player made last, also ones made later', () => {
  const look = applyLayout(layout('completionist'), {
    shared,
    genre: null,
    own: ['mine'],
  });
  expect(toTabOrder(look.tabOrder, ['mine']).at(-1)?.id).toBe('mine');
  const later = applyLayout(layout('completionist'), { shared, genre: null });
  expect(
    toTabOrder(later.tabOrder, ['new', 'newer'])
      .map(({ id }) => id)
      .slice(-2),
  ).toEqual(['new', 'newer']);
});

it('knows which layout a game has, until something is changed', () => {
  for (const one of choices) {
    const game = {
      genre: 'horror' as const,
      ...applyLayout(one, { shared, genre: 'horror' }),
    };
    expect(layoutOf(game, choices, shared)?.id).toBe(one.id);
    expect(layoutOf({ ...game, tabs: '-notes' }, choices, shared)).toBeNull();
    const moved = fromSections([...toSections(game.sections)].reverse());
    expect(layoutOf({ ...game, sections: moved }, choices, shared)).toBeNull();
  }
});

it('offers the arrangement for every game, while that is no longer the usual one', () => {
  const mine = applyView(shared, 'simple');
  const all = layoutChoices(mine, []);
  expect(startingLayout(all, null).name).toBe('Like your other games');
  expect(applyLayout(startingLayout(all, null), { shared: mine, genre: null })).toEqual(plainLook);
  const full = applyLayout(
    all.find(({ id }) => id === 'full')!,
    { shared: mine, genre: null },
  );
  expect(viewOf(toSections(full.sections))).toBe('everything');
});

it('makes a layout of a changed page and reads it back', () => {
  const look = applyLayout(layout('story'), {
    shared,
    genre: null,
    own: ['mine'],
  });
  const game = {
    genre: null,
    ...look,
    tabs: 'code,-place',
    sections: 'journal,-photos',
  };
  const made = layoutFrom(' Hunt ', game, shared);
  expect(made).toMatchObject({
    name: 'Hunt',
    startingTabs: 'person,notes,mystery,code',
  });
  const own = readOwnLayouts(writeOwnLayouts([made]));
  expect(own).toEqual([made]);
  const all = layoutChoices(shared, own);
  const next = applyLayout(all.at(-1)!, { shared, genre: 'sports' });
  expect(tabsOf({ genre: 'sports', ...next })).toEqual(['journal', 'person', 'notes', 'mystery', 'code']);
  // The game it was made from has it too, without another tap.
  expect(
    layoutOf(
      {
        genre: null,
        ...applyLayout(all.at(-1)!, { shared, genre: null, game }),
      },
      all,
      shared,
    )?.id,
  ).toBe('own:Hunt');
  for (const broken of [null, '', '{', '{}', '[1,null,{"name":"x"}]'])
    expect(readOwnLayouts(broken)).toEqual([]);
});

it('gives new games the picked layout, and leaves the others alone', async () => {
  const { games, settings, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const old = await games.add({ title: 'Tidewatch', genre: 'rpg' });
  await settings.set('startingLayout', 'story');
  const next = await games.add({ title: 'Glass Orchard', genre: 'rpg' });
  expect(layoutOf(next, choices, shared)?.id).toBe('story');
  expect(await games.find(old.id)).toMatchObject(plainLook);
  // One that was picked for this game wins.
  const own = await games.add({ title: 'Red Relay' }, undefined, plainLook);
  expect(own).toMatchObject(plainLook);

  await games.setLook(old.id, applyLayout(layout('simple'), { shared, genre: 'rpg' }));
  expect(layoutOf((await games.find(old.id))!, choices, shared)?.id).toBe('simple');
  await games.setLook(old.id, plainLook);
  expect(await games.find(old.id)).toMatchObject(plainLook);
  await close();
});
