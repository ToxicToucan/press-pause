import { canFileIn, countTabs, fromTabChoices, isTabOn, tabIds, toTabChoices } from '@/domain/games/tabs';
import { genres, type Genre } from '@/domain/games/game';

const none = countTabs([], 0, 0, 0);
const on = (genre: Genre | null, saved: string | null = null, counts = none) =>
  tabIds.filter((id) => isTabOn(id, genre, toTabChoices(saved), counts));

it('starts every game with Notes, and the other tabs wait for something to be in them', () => {
  expect(on(null)).toEqual(['journal', 'notes']);
  expect(on('horror')).toEqual(['journal', 'notes']);
  expect(on('horror', null, { ...none, puzzle: 1 })).toEqual(['journal', 'notes', 'puzzle']);
});

it('files things in the tabs that fit the genre before those are on, unless they were turned off', () => {
  const files = (genre: Genre | null, tabs: string | null = null, startingTabs: string | null = null) =>
    canFileIn({ genre, tabs, startingTabs }, on(genre, tabs));
  expect(files(null)).toEqual(['journal', 'notes', 'mystery', 'item', 'place', 'person']);
  expect(files('puzzle')).toEqual(expect.arrayContaining(['mystery', 'puzzle', 'code']));
  expect(files(null, '-item')).not.toContain('item');
  expect(files(null, null, 'notes')).toEqual(['journal', 'notes']);
  const without = (Object.keys(genres) as Genre[]).filter((genre) => !files(genre).includes('mystery'));
  expect(without).toEqual(['fighting', 'racing', 'sports']);
});

it('lets the player win over the genre, and never drops a tab with something in it', () => {
  const full = { ...none, code: 1, mystery: 2 };
  expect(on('sports', null, full)).toEqual(expect.arrayContaining(['mystery', 'code']));
  expect(on('sports', '-code', full)).not.toContain('code');
  expect(on('sports', 'power')).toContain('power');
  expect(on(null, '-journal,maps')).toEqual(on(null));
  expect(fromTabChoices(toTabChoices('power,-code,maps'))).toBe('-code,power');
  expect(fromTabChoices({})).toBeNull();
});
