import { countTabs, fromTabChoices, isTabOn, tabIds, toTabChoices } from '@/domain/games/tabs';
import { genres, type Genre } from '@/domain/games/game';

const none = countTabs([], 0, 0, 0);
const on = (genre: Genre | null, saved: string | null = null, counts = none) =>
  tabIds.filter((id) => isTabOn(id, genre, toTabChoices(saved), counts));

it('starts almost every game with the usual tabs, and leaves mysteries out of a few', () => {
  expect(on(null)).toEqual(['journal', 'notes', 'mystery', 'item', 'place', 'person']);
  expect(on('horror')).toContain('puzzle');
  expect(on('puzzle')).toEqual(expect.arrayContaining(['mystery', 'puzzle', 'code']));
  const without = (Object.keys(genres) as Genre[]).filter((genre) => !on(genre).includes('mystery'));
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
