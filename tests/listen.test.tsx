import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { voiceSpeeds } from '@/domain/listen/voice';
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
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
    { identifier: 'b', name: 'Bo', language: 'en-GB', quality: 'Enhanced' },
  ]),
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
/** The speeds of the Listen page are behind one button. */
const showSpeeds = () => press(/^Change the speed/);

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
  await fireEvent.press(await screen.findByRole('radio', { name: 'To solve' }));
  expect(await screen.findByText('Nothing left to solve.')).toBeTruthy();
  expect(Speech.stop).toHaveBeenCalled();
  expect(said()).toHaveLength(1);
});

it('stays quiet when the speed changes after Stop, or after the words changed', async () => {
  await openListen();
  await waitFor(() => expect(said()).toHaveLength(1));
  await press('Stop');
  expect(screen.queryByRole('radio', { name: 'Speed, one and a half' })).toBeNull();
  await showSpeeds();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Speed, one and a half' }));
  await press('Play');
  await waitFor(() => expect(said()).toHaveLength(2));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Full recap' }));
  await screen.findByRole('button', { name: 'Play' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Speed, normal' }));
  await act(async () => jest.advanceTimersByTime(1000));
  expect(said()).toHaveLength(2);
});

it('shows the words when the phone has no voice', async () => {
  jest.mocked(Speech.getAvailableVoicesAsync).mockResolvedValueOnce([]);
  await openListen();
  expect(await screen.findByText(/can't read aloud right now/)).toBeTruthy();
  expect(screen.getByText('Light the lamp.')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
  // The voice can be there a moment later.
  await press('Try again');
  await waitFor(() => expect(speak).toHaveBeenCalled());
  expect(screen.queryByText(/can't read aloud right now/)).toBeNull();
});

it('O: uses the voice, speed and names that were picked, and leaves the notes alone', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.entries.add({ gameId: id, kind: 'todo', text: 'Find Nyx' });
  await journal.settings.set('listenMode', 'objectives');
  await journal.settings.set('voice', 'removed');
  await journal.close();
  await renderRouter('./src/app', { initialUrl: '/voice' });

  expect(await screen.findByText(/isn't on this phone/)).toBeTruthy();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Speed, one and a half' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Ada' }));
  await waitFor(() =>
    expect(speak.mock.calls.at(-1)?.[1]).toMatchObject({ voice: 'a', rate: voiceSpeeds.fast.phoneRate }),
  );
  await fireEvent.changeText(await screen.findByLabelText('Name'), 'Nyx');
  await fireEvent.changeText(await screen.findByLabelText('Say it like'), 'Nicks');
  await press('Save and hear it');
  await waitFor(() => expect(said().at(-1)).toBe('Nicks'));

  await act(async () => router.push({ pathname: '/game/[id]/listen', params: { id, play: 'yes' } }));
  await waitFor(() => expect(said().at(-1)).toBe('To do.'));
  await finishSentence();
  expect(said().at(-1)).toBe('Find Nicks.');
  expect(speak.mock.calls.at(-1)?.[1]).toMatchObject({
    voice: 'a',
    language: 'en-US',
    rate: voiceSpeeds.fast.phoneRate,
  });
  expect(screen.getByText('Find Nyx.')).toBeTruthy();

  // Another speed says the same line again, and doesn't go back to the start.
  const before = speak.mock.calls.length;
  await showSpeeds();
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Speed, double' })).at(-1)!);
  await waitFor(() => expect(speak).toHaveBeenCalledTimes(before + 1));
  expect(speak.mock.calls.at(-1)?.[0]).toBe('Find Nicks.');
  expect(speak.mock.calls.at(-1)?.[1]).toMatchObject({ rate: voiceSpeeds.fastest.phoneRate });
  // While paused it only changes for when it goes on.
  await press('Pause');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Speed, normal' })).at(-1)!);
  expect(speak).toHaveBeenCalledTimes(before + 1);
});
