import { renderRouter, screen } from 'expo-router/testing-library';

import { shortPlatform } from '@/domain/platform';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

it('shows a short system and the year under a cover, and stars on it once it has them', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const rated = await journal.games.add({
    title: 'Glass Orchard',
    platform: 'Super Nintendo Entertainment System',
    releaseYear: 1994,
  });
  await journal.games.setStatus(rated.id, { rating: { score: 75, as: 'ten' } });
  await journal.games.add({ title: 'Paper Comet', platform: 'PlayStation 2' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });

  // Out loud it is still the whole system.
  expect(
    await screen.findByRole('button', {
      name: 'Glass Orchard, Super Nintendo Entertainment System · 1994, 3.75 stars',
    }),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Paper Comet, PlayStation 2' })).toBeTruthy();
  expect(screen.getByText('SNES')).toBeTruthy();
  expect(screen.getByText('1994')).toBeTruthy();
  expect(screen.getByText('PS2')).toBeTruthy();
  expect(screen.getAllByTestId('star-strip', { includeHiddenElements: true })).toHaveLength(1);
  app.unmount();
});

it('keeps the name of a system it does not know', () => {
  expect(shortPlatform('nintendo switch')).toBe('NS');
  expect(shortPlatform('My own console')).toBe('My own console');
});
