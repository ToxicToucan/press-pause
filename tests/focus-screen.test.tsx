import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
afterEach(() => jest.useRealTimers());

/** What was open is kept by the id of the game, so each test has ids of its own. */
let count = 0;
const open = () => openJournal(openNodeDriver(path()), fakeTools(`test${++count}`));
const resize = async (width: number, height: number) => {
  const size = { width, height, scale: 3, fontScale: 1 };
  await act(async () => Dimensions.set({ window: size, screen: size }));
};
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const pickTab = async (name: string, at = 0) =>
  fireEvent.press((await screen.findAllByRole('tab', { name }))[at]);
const openTabs = () =>
  screen.getAllByRole('tab', { selected: true }).map((tab) => tab.props.accessibilityLabel ?? '');

/** A game with two goals, one with steps, and something pinned. */
async function start() {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const add = (text: string, more = {}) =>
    journal.entries.add({ ...blankEntry, gameId: id, kind: 'todo', text, ...more });
  const step = (text: string) => ({ id: null, text, optional: false });
  const bell = await add('Ring the bell');
  const gems = await add('Find the gems', { steps: [step('Red gem'), step('Blue gem')] });
  await journal.entries.setGoals(id, { picked: [bell.id, gems.id], added: [] });
  const code = await journal.entries.add({ ...blankEntry, gameId: id, kind: 'note', text: 'Safe is 4812' });
  await journal.entries.setPinned(code.id, true);
  return { journal, id, bell, gems };
}

it('opens from a game while a session is on, and finishes goals', async () => {
  const { journal, id, bell } = await start();
  await journal.close();
  await resize(466, 678);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByRole('button', { name: /^Start session/ });
  expect(screen.queryByRole('button', { name: 'Focus Mode' })).toBeNull();
  await press(/^Start session/);
  await press('Focus Mode');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/focus`));
  await press('Done: Ring the bell');
  // The next one takes its place.
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Finished: Red gem' }));
  expect(await screen.findByText(/1 of 2/)).toBeTruthy();
  // It stays in sight from another tab.
  await pickTab('Pinned');
  expect(await screen.findByRole('button', { name: 'Safe is 4812' })).toBeTruthy();
  await press('Goal: Find the gems');
  expect(await screen.findByRole('checkbox', { name: 'Finished: Blue gem' })).toBeTruthy();
  await press('Back');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  app.unmount();
  const after = await open();
  expect((await after.entries.find(bell.id))?.doneAt).toBeTruthy();
  await after.close();
});

it('adds a tab of the player’s own, and a note written there goes in it', async () => {
  const { journal, id } = await start();
  await journal.close();
  await resize(466, 678);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/focus` });
  await press('Add or remove tabs');
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Guide/ }));
  await waitFor(() => expect(screen.queryByRole('tab', { name: 'Guide' })).toBeNull());
  await fireEvent.changeText(screen.getByLabelText('Name of a new tab'), 'Recipes');
  await press('+ Tab');
  await waitFor(() =>
    expect(screen.getByRole('tab', { name: 'Recipes' }).props.accessibilityState.selected).toBe(true),
  );
  await press('Add a note');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/write`));
  app.unmount();
  const after = await open();
  const [own] = await after.ownTabs.list(id);
  expect(own.name).toBe('Recipes');
  expect((await after.games.find(id))?.focusTabs).toBe(`goals,map,pinned,${own.id}`);
  await after.close();
});

it('shows two when open, swaps them, and keeps what was made large when it folds', async () => {
  const { journal, id } = await start();
  await journal.close();
  await resize(951, 669);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/focus` });
  await waitFor(() => expect(screen.getAllByRole('tab', { name: 'Goals' })).toHaveLength(2));
  const selected = (name: string) =>
    screen.getAllByRole('tab', { name }).map((tab) => tab.props.accessibilityState.selected);
  expect(openTabs()).toHaveLength(2);
  await pickTab('Map', 0);
  expect(selected('Map')).toEqual([true, false]);
  expect(selected('Goals')).toEqual([false, true]);
  await press('Fill the screen with Goals');
  expect(selected('Goals')).toEqual([true]);
  await resize(466, 678);
  expect(selected('Goals')).toEqual([true]);
  await resize(951, 669);
  await press('Show two again');
  expect(selected('Map')).toEqual([true, false]);
  app.unmount();
});

it('sends the buttons away after a while, and Done works without bringing them back', async () => {
  const { journal, id } = await start();
  await journal.close();
  await resize(466, 678);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/focus` });
  await screen.findByRole('button', { name: 'Done: Ring the bell' });
  const page = screen.getByTestId('focus');
  const at = { nativeEvent: { pageX: 200, pageY: 500, touches: [{ pageX: 200, pageY: 500 }] } };
  const tap = async (view = page) => {
    await fireEvent(view, 'touchStart', at);
    await fireEvent(view, 'touchEnd', at);
  };
  // A tap on empty space sends them off at once.
  await tap();
  await fireEvent(page, 'responderRelease', at);
  expect(screen.queryByRole('tab', { name: 'Goals' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  // What finishes the goal still works, and nothing comes back for it.
  const done = screen.getByRole('button', { name: 'Done: Ring the bell' });
  await fireEvent(done, 'touchStart', at);
  await fireEvent(page, 'touchStart', at);
  await fireEvent.press(done);
  await fireEvent(page, 'touchEnd', at);
  expect(await screen.findByRole('checkbox', { name: 'Finished: Red gem' })).toBeTruthy();
  expect(screen.queryByRole('tab', { name: 'Goals' })).toBeNull();
  // The next one only brings them back.
  await tap();
  await fireEvent(page, 'responderRelease', at);
  expect(screen.getByRole('tab', { name: 'Goals' })).toBeTruthy();

  jest.useFakeTimers();
  await tap();
  await act(async () => jest.advanceTimersByTime(14_000));
  expect(screen.getByRole('tab', { name: 'Goals' })).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(1_500));
  expect(screen.queryByRole('tab', { name: 'Goals' })).toBeNull();
  app.unmount();
});
