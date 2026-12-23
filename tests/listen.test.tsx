import * as Speech from 'expo-speech';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  pause: jest.fn(async () => undefined),
  getAvailableVoicesAsync: jest.fn(async () => [{ identifier: 'a' }]),
}));
const speak = jest.mocked(Speech.speak);
const said = () => speak.mock.calls.map(([text]) => text);
const finishSentence = () =>
  act(async () => (speak.mock.calls.at(-1)![1] as { onDone: () => void }).onDone());

beforeEach(() => {
  jest.clearAllMocks();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

async function openListen() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.entries.add({ gameId: id, kind: 'todo', text: 'Light the lamp' });
  await journal.entries.add({ gameId: id, kind: 'todo', text: 'Wake the ferryman' });
  await journal.settings.set('listenMode', 'objectives');
  await journal.close();
  return renderRouter('./src/app', { initialUrl: `/game/${id}/listen?play=yes` });
}

it('reads by itself, one sentence after another, and pauses and goes on from the same one', async () => {
  await openListen();
  await waitFor(() => expect(said()).toEqual(['To do.']));
  await finishSentence();
  expect(said()).toEqual(['To do.', 'Wake the ferryman.']);
  // Every word it says is on the page.
  expect(screen.getByText('Wake the ferryman.')).toBeTruthy();

  await press('Pause');
  // A late answer from the sentence that was cut off doesn't start the next one twice.
  await press('Go on');
  await waitFor(() => expect(said()).toHaveLength(3));
  expect(said().at(-1)).toBe('Wake the ferryman.');
  await act(async () => (speak.mock.calls[1][1] as { onDone: () => void }).onDone());
  expect(said()).toHaveLength(3);

  await finishSentence();
  await finishSentence();
  expect(await screen.findByRole('button', { name: 'Play again' })).toBeTruthy();
});

it('stops when another way of listening is picked', async () => {
  await openListen();
  await waitFor(() => expect(said()).toHaveLength(1));
  jest.mocked(Speech.stop).mockClear();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Discoveries' }));
  expect(await screen.findByText('Nothing unresolved.')).toBeTruthy();
  expect(Speech.stop).toHaveBeenCalled();
  expect(said()).toHaveLength(1);
});

it('shows the words when the phone has no voice', async () => {
  jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([]);
  await openListen();
  expect(await screen.findByText(/can't read aloud right now/)).toBeTruthy();
  expect(screen.getByText('Light the lamp.')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
});
