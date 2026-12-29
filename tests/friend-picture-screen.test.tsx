import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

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

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));

it('makes a picture of a game for a friend, and remembers what stays off it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(id, {
    playState: 'beaten',
    rating: { score: 80, as: 'stars' },
    story: 80,
    review: 'The mayor did it',
  });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Progress and rating/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Send to a friend' }));
  expect(await screen.findByLabelText('Finished. Lantern Hollow. 4 stars. Story 80%')).toBeTruthy();
  // Nothing was timed, so there is no switch for it.
  expect(screen.queryByRole('checkbox', { name: 'Time played' })).toBeNull();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Stars' }));
  expect(await screen.findByLabelText('Finished. Lantern Hollow. Story 80%')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Say something (optional)'), 'Your turn');
  expect(await screen.findByLabelText('Finished. Lantern Hollow. Story 80%. Your turn')).toBeTruthy();
  app.unmount();

  const again = await renderRouter('./src/app', {
    initialUrl: `/game/${id}/share`,
  });
  expect(await screen.findByLabelText('Finished. Lantern Hollow. Story 80%. Your turn')).toBeTruthy();
  again.unmount();
  const after = await open('later');
  await waitFor(async () => expect(await after.settings.get('friendLeavesOut')).toBe('stars'));
  await after.close();
});
