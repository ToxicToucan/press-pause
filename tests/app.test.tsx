import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { openNodeDriver } from './node-driver';
import { fakeTools, useTemporaryJournalPath } from './helpers';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));

// The test preset replaces this native call with one that returns nothing.
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

it('adds a game by title and still has it after a restart', async () => {
  const fetchSpy = jest.spyOn(globalThis, 'fetch');
  const app = await renderRouter('./src/app');
  await fireEvent.press(await screen.findByText('Add a game'));
  await fireEvent.changeText(await screen.findByLabelText('Game title'), 'Lantern Hollow');
  // Two taps before React can redraw, as an impatient thumb would do it.
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props;
  await act(async () => {
    onClick({ stopPropagation: () => undefined });
    onClick({ stopPropagation: () => undefined });
  });
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await app.unmount();

  await renderRouter('./src/app', { initialUrl: '/library' });
  expect(await screen.findByText('1 game')).toBeTruthy();
  expect(screen.getByLabelText(/^Lantern Hollow/)).toBeTruthy();
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('saves a discovery in two taps plus typing, then resolves it and undoes that', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByText('+ Discovery'));
  await fireEvent.changeText(await screen.findByLabelText('Discovery text'), 'Weird door near waterfall');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));

  await fireEvent.press(await screen.findByLabelText('Resolved: Weird door near waterfall'));
  expect(await screen.findByText('Show finished (1)')).toBeTruthy();
  await fireEvent.press(screen.getByText('Undo'));
  await waitFor(() => expect(screen.queryByText('Show finished (1)')).toBeNull());
  expect(screen.getByText('Weird door near waterfall')).toBeTruthy();
});

it('deletes a game and brings it back with Undo', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();

  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByLabelText('More for Tidewatch'));
  await fireEvent.press(await screen.findByText('Delete game'));
  expect(await screen.findByText('Deleted Tidewatch')).toBeTruthy();
  expect(await screen.findByText(/Every game you add shows up here/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Undo'));
  expect(await screen.findByText('1 game')).toBeTruthy();
});

it('shows a way back when the journal cannot be opened', async () => {
  mockOpen.mockRejectedValueOnce(new Error('disk is full'));
  await renderRouter('./src/app');
  expect(await screen.findByText("Your journal didn't open")).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Add a game')).toBeTruthy();
});
