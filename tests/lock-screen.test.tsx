import * as Speech from 'expo-speech';
import { AppState } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import type { ListenCommand } from '@/state/listen/lock-screen';
import { openJournal } from '@/storage/journal';

import app from '../app.json';
import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockCalls: string[] = [];
/** Seconds done, seconds in all, and the speed. */
const mockTimes: number[][] = [];
const mockSkips: number[] = [];
let mockCommand: ((event: { command: ListenCommand }) => void) | undefined;
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('@/state/listen/lock-screen', () => ({
  lockScreenTitles: { recap: 'Recap', page: 'Journal' },
  listenControls: {
    playing: async (title: string, ...time: number[]) => {
      mockCalls.push(`playing ${title}`);
      mockTimes.push(time);
    },
    moved: async (...time: number[]) => void mockTimes.push(time),
    paused: async (title: string, ...time: number[]) => {
      mockCalls.push(`paused ${title}`);
      mockTimes.push(time);
    },
    setSkip: async (seconds: number) => void mockSkips.push(seconds),
    stopped: async () => void mockCalls.push('stopped'),
    addListener: (_: string, listener: typeof mockCommand) => {
      mockCommand = listener;
      return { remove: () => (mockCommand = undefined) };
    },
  },
}));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
  ]),
}));

const speak = jest.mocked(Speech.speak);
const said = () => speak.mock.calls.map(([text]) => text);
const command = (name: ListenCommand) => act(async () => mockCommand!({ command: name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

const ferryman = 'Wake the ferryman before the second bell, and ask him about the moon symbol on the gate';

it('N: goes on while locked, obeys headphones, and never puts the game on the lock screen', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.entries.add({ gameId: id, kind: 'todo', text: 'Light the lamp' });
  await journal.entries.add({ gameId: id, kind: 'todo', text: ferryman });
  await journal.settings.set('listenMode', 'objectives');
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/listen?play=yes` });
  await waitFor(() => expect(said()).toEqual(['To do.']));
  expect(mockCalls.at(-1)).toBe('playing Recap');

  await act(async () => listen.mock.calls.forEach(([, changed]) => changed('background')));
  expect(await screen.findByRole('button', { name: 'Pause' })).toBeTruthy();

  // Five seconds on is past the end of a short line, and in the middle of the next one.
  await command('forward');
  await waitFor(() => expect(said().at(-1)).toBe('symbol on the gate.'));
  // Headphones came off, or a call came in.
  await command('pause');
  expect(mockCalls.at(-1)).toBe('paused Recap');
  // The time there moves on, and what it all takes stays about the same.
  const [done, all] = mockTimes.at(-1)!;
  expect(done).toBeGreaterThan(4);
  expect(done).toBeLessThan(all);
  expect(Math.abs(all - mockTimes[0][1])).toBeLessThan(2);
  expect(new Set(mockSkips)).toEqual(new Set([5]));
  expect(Speech.stop).toHaveBeenCalled();
  const before = said().length;
  // The sentence that was cut off can't start the next one.
  await act(async () => (speak.mock.calls.at(-1)![1] as { onDone: () => void }).onDone());
  expect(said()).toHaveLength(before);

  await command('toggle');
  await waitFor(() => expect(said().length).toBe(before + 1));
  // It goes on from the word it stopped at.
  expect(said().at(-1)).toBe('symbol on the gate.');
  await command('back');
  await waitFor(() => expect(said().at(-1)).toBe('To do.'));
  // One sentence at a time, whatever is tapped twice.
  const now = said().length;
  await act(async () => {
    mockCommand!({ command: 'play' });
    mockCommand!({ command: 'play' });
  });
  expect(said()).toHaveLength(now);

  await fireEvent.press(await screen.findByRole('button', { name: 'Stop' }));
  await waitFor(() => expect(mockCalls.at(-1)).toBe('stopped'));
  expect(mockCalls.join()).not.toContain('Lantern');
  await screen.unmount();
  expect(mockCommand).toBeUndefined();
});

it('may play while the phone is locked', () => {
  expect(JSON.stringify(app.expo.plugins)).toContain('"enableBackgroundPlayback":true');
});
