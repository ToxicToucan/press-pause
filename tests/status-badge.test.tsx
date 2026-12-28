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

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
/** The menu comes first, before the Status box, which has the same choices. */
const choice = (name: string) => screen.getAllByRole('checkbox', { name })[0];

it('puts a game on Up next and Favorite from its status icon, next to its play state', async () => {
  const journal = await open();
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard']) ids.push((await journal.games.add({ title })).id);
  await journal.games.saveQueue(ids);
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${ids[0]}` });
  const read = async () => {
    const second = await open();
    const list = await second.games.list();
    await second.close();
    return ids.map((id) => list.find((game) => game.id === id)!);
  };

  await press("Status, Haven't started");
  expect(choice('Up next')).toBeChecked();
  expect(choice('Favorite')).not.toBeChecked();
  await fireEvent.press(choice('Favorite'));
  await screen.findByText('Added Tidewatch to favorites');
  expect((await read())[0]).toMatchObject({
    favorite: true,
    playState: 'notStarted',
  });

  // Out of line and back again, in the same place.
  await press("Status, Haven't started");
  expect(choice('Favorite')).toBeChecked();
  await fireEvent.press(choice('Up next'));
  await screen.findByText('Took Tidewatch out of Up next');
  expect((await read())[0].queuePosition).toBeNull();
  await press('Undo');
  await waitFor(() => expect(choice('Up next')).toBeChecked());
  expect((await read()).map((game) => game.queuePosition)).toEqual([1, 2]);
});
