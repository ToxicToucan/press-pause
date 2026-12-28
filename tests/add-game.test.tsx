import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

it('adds a game as beaten, with the rating that was typed', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/add-game' });
  await type('Game title', 'Lantern Hollow');
  await fireEvent.press(await screen.findByRole('radio', { name: 'Beaten' }));
  await press('Type a rating, now not rated');
  await type('Your rating', '11/10');
  // Something that is no rating is never dropped without a word.
  await press('Save');
  expect((await screen.findAllByText(/^Write a rating such as/)).length).toBeGreaterThan(0);
  expect(app.getPathname()).toBe('/add-game');
  // Save takes what is in the box, also without a tap on Save rating.
  await type('Your rating', '8.7/10');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await act(async () => app.unmount());

  const journal = await open();
  const [game] = await journal.games.list();
  expect(game).toMatchObject({
    title: 'Lantern Hollow',
    playState: 'beaten',
    rating: { score: 87, as: 'ten' },
    // Nobody said when, and today would be a guess.
    finishedOn: null,
  });
  expect((await journal.player.finished()).before).toBe(1);
  await journal.close();
});

it('still needs only a title', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/add-game' });
  await type('Game title', 'Tidewatch');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await act(async () => app.unmount());

  const journal = await open();
  expect((await journal.games.list())[0]).toMatchObject({ playState: 'notStarted', rating: null });
  expect(await journal.games.listStateChanges()).toEqual([]);
  await journal.close();
});
