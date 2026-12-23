import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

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

it('says what to do in an empty journal', async () => {
  await (await open()).close();
  const app = await renderRouter('./src/app', { initialUrl: '/pick' });
  expect(await screen.findByText(/^Nothing to pick from yet/)).toBeTruthy();
  await app.unmount();
});

it('picks the only game on hold, says why, and lines it up', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'onHold' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/pick?source=onHold' });
  await press('Pick for me');
  expect(await screen.findByText('Lantern Hollow')).toBeTruthy();
  expect(screen.getByText('On hold.')).toBeTruthy();
  await press('Add to Up next');
  expect(await screen.findByText("It's in Up next.")).toBeTruthy();
  await app.unmount();
});

it('shows a finished game and the time played', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.sessions.add({
    id: 's',
    gameId: id,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: 'Played',
    playedAt: '2026-02-10T12:00:00.000Z',
    minutes: 95,
  });
  await journal.games.setStatus(id, { finishedOn: '2026-02-10' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/numbers' });
  expect(await screen.findByRole('button', { name: 'Lantern Hollow, 1 h 35 min' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Lantern Hollow, February 10, 2026' })).toBeTruthy();
  await app.unmount();
});
