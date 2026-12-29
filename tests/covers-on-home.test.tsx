import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { shortPlatform } from '@/domain/games/platform';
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
  await journal.settings.set('shelfLook', 'simple');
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
  await app.unmount();
});

it('shows a percentage on covers when the player wants that, and stars again without it', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.setStatus(id, { rating: { score: 87, as: 'ten' } });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/look' });
  const choice = await screen.findByRole('switch', { name: /^Ratings in % on covers/ });
  expect(choice).not.toBeChecked();
  await fireEvent.press(choice);
  await waitFor(() => expect(screen.getByRole('switch', { name: /^Ratings in % on covers/ })).toBeChecked());

  await app.unmount();
  const home = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('button', { name: /^Glass Orchard, .*rated 87%$/ })).toBeTruthy();
  expect(screen.getByText('87%', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('star-strip', { includeHiddenElements: true })).toBeNull();
  // Every other page keeps the stars.
  await home.unmount();
  const page = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect((await screen.findAllByText(/4\.35 stars/)).length).toBeGreaterThan(0);
  await page.unmount();
});

it('shows a cover, the state in its color and the facts on each line of the list', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({
    title: 'Glass Orchard',
    platform: 'Super Nintendo Entertainment System',
    releaseYear: 1994,
  });
  await journal.games.setStatus(id, {
    playState: 'onHold',
    favorite: true,
    overall: 40,
    rating: { score: 75, as: 'ten' },
  });
  await journal.playTime.setTotal(id, 130);
  const { id: secret } = await journal.games.add({ title: 'Paper Comet' });
  await journal.games.setStatus(secret, { overall: 55, hidesProgress: true });
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });

  expect(
    await screen.findByRole('button', {
      name: /^Glass Orchard, Favorite, On hold, Super Nintendo Entertainment System · 1994, 3.75 stars, 40% done, 2 h played/,
    }),
  ).toBeTruthy();
  expect(screen.getByText(/^On hold.*SNES - 1994.*40%$/)).toBeTruthy();
  expect(screen.getByText(/^2 h/)).toBeTruthy();
  // Nothing is made up for a game that has only a title, and hidden progress stays hidden.
  expect(screen.getByRole('button', { name: "Paper Comet, Haven't started" })).toBeTruthy();
  expect(screen.queryByText(/55%/, { includeHiddenElements: true })).toBeNull();
  await app.unmount();
});

it('keeps the name of a system it does not know', () => {
  expect(shortPlatform('nintendo switch')).toBe('NS');
  expect(shortPlatform('My own console')).toBe('My own console');
});
