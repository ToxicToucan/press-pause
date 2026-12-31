import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { blankEntry } from '@/domain/journal/entry';
import { isSame } from '@/domain/basics/is-same';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
afterEach(() => jest.restoreAllMocks());

async function openGame(todos: string[]) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  for (const text of todos) await journal.entries.add({ ...blankEntry, gameId: id, kind: 'todo', text });
  await journal.close();
  return renderRouter('./src/app', { initialUrl: `/game/${id}` });
}
const rope = () => screen.queryByLabelText('Finished: Buy rope');

it('keeps a ticked line in its place for a moment, then moves it away', async () => {
  const app = await openGame(['Buy rope', 'Ask the smith']);
  await fireEvent.press(await screen.findByLabelText('Finished: Buy rope'));
  await waitFor(() => expect(screen.getByText('Finished “Buy rope”')).toBeTruthy());
  expect(rope()).toBeChecked();
  expect(screen.queryByText('Show finished (1)')).toBeNull();
  expect(await screen.findByText('Show finished (1)')).toBeTruthy();
  expect(rope()).toBeNull();
  await act(async () => app.unmount());
});

it('moves it away at once when the phone asks for less movement', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const app = await openGame(['Buy rope']);
  await fireEvent.press(await screen.findByLabelText('Finished: Buy rope'));
  await waitFor(() => expect(screen.getByText('Finished “Buy rope”')).toBeTruthy());
  await waitFor(() => expect(rope()).toBeNull(), { timeout: 200 });
  await act(async () => app.unmount());
});

it('knows when two answers from the journal say the same', () => {
  const game = { id: 'a', tags: ['x', 'y'], place: null };
  expect(isSame(game, { ...game, tags: ['x', 'y'] })).toBe(true);
  expect(isSame(game, { ...game, tags: ['y', 'x'] })).toBe(false);
  expect(isSame({ a: undefined }, { b: undefined })).toBe(false);
  expect(isSame([], {})).toBe(false);
  // Nothing but plain data can be compared by what it lists.
  expect(isSame(new Map([['a', 1]]), new Map([['a', 2]]))).toBe(false);
  expect(isSame(new Date(0), new Date(1))).toBe(false);
});
