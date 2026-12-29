import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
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
const wiki = {
  kind: 'wiki',
  url: 'https://wiki.example/hollow',
  label: null,
  language: null,
  start: null,
} as const;

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Moon door code' });
  await journal.links.add(gameId, wiki, { personId: null, placeId: null, entryId: null }, true);
  return { journal, gameId };
}

it('starts a blind replay from the game page, undoes it, starts it again and goes back', async () => {
  const { journal, gameId } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  expect(await screen.findByText('Moon door code')).toBeTruthy();
  expect(screen.queryByText(/playthroughs$/)).toBeNull();

  await press('More for Lantern Hollow');
  await press('Playthroughs and copies');
  await press('Another playthrough');
  await press('Start');
  await waitFor(() => expect(screen.queryByText('Moon door code')).toBeNull());
  expect(app.getPathname()).toBe(`/game/${gameId}`);
  await press('Undo');
  expect(await screen.findByText('Moon door code')).toBeTruthy();

  await press('More for Lantern Hollow');
  await press('Playthroughs and copies');
  await press('Another playthrough');
  await fireEvent.press(await screen.findByRole('radio', { name: 'New Game+' }));
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Bring my links/ }));
  await press('Start');
  await press('New Game+, 2 playthroughs');
  expect(app.getPathname()).toBe(`/game/${gameId}/runs`);
  await press(/^First playthrough/);
  await press('Open this one');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}`));
  expect(await screen.findByText('Moon door code')).toBeTruthy();
  app.unmount();

  const after = await open();
  const [first, second] = await after.playthroughs.list(gameId);
  expect([first.isCurrent, second.kind]).toEqual([true, 'newGamePlus']);
  await after.playthroughs.switchTo(second.id);
  expect(await after.links.list(gameId)).toHaveLength(1);
  await after.close();
});

it('asks to end an open session first, and renames and deletes', async () => {
  const { journal, gameId } = await start();
  await journal.playthroughs.start(gameId, { kind: 'replay', name: null, keepLinks: false });
  await journal.playTime.start(gameId);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/runs` });
  expect(await screen.findByText('A session is open')).toBeTruthy();
  await press(/^First playthrough/);
  await press('Open this one');
  expect(await screen.findByText('A session is still open. End it first.')).toBeTruthy();

  await press(/^Replay/);
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Name, if you want one'), 'No deaths');
  await press('Save');
  expect(await screen.findByText('No deaths')).toBeTruthy();
  await press(/^First playthrough/);
  await press('Delete');
  await waitFor(() => expect(screen.queryByText('First playthrough')).toBeNull());
  await press('Undo');
  expect(await screen.findByText('First playthrough')).toBeTruthy();
  app.unmount();
});
