import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry, type EntryDetails } from '@/domain/journal/entry';
import { aboutControls, photosAbout, wholeGame } from '@/domain/pictures/photo';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockPick = jest.fn();
jest.mock('@/state/pictures/photos', () => ({
  ...jest.requireActual('@/state/pictures/photos'),
  pickPhoto: (from: string) => mockPick(from),
}));
const mockAwake = { on: new Set<string>() };
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async (tag: string) => void mockAwake.on.add(tag),
  deactivateKeepAwake: async (tag: string) => void mockAwake.on.delete(tag),
}));

const picture = { data: 'QUJD', width: 40, height: 30 };
beforeEach(() => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  mockPick.mockResolvedValue(picture);
  mockAwake.on.clear();
});

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);

async function start() {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  const add = (kind: 'note' | 'todo' | 'discovery', text: string, more: Partial<EntryDetails> = {}) =>
    journal.entries.add({ ...blankEntry, ...more, kind, text, gameId: id });
  return { journal, id, add };
}

it('takes a photo in Quick add, which needs a game, and saves both together', async () => {
  const { journal, id } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/inbox' });
  await press('Add a photo');
  await press('Take a photo');
  expect(mockPick).toHaveBeenCalledWith('camera');
  expect(await screen.findByLabelText('Photo 1')).toBeTruthy();
  expect(await screen.findByText('Pick a game above to save the photo with it.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Tidewatch' }));
  await press('Save');
  await waitFor(() => expect(screen.queryByLabelText('Photo 1')).toBeNull());
  await act(async () => app.unmount());

  const after = await open();
  const [note] = await after.entries.list(id);
  expect(note.text).toBe('Photo');
  expect(photosAbout(await after.photos.list(id), { ...wholeGame, entryId: note.id })).toHaveLength(1);
  expect(await after.drafts.get('photos/inbox')).toBeNull();
  await after.close();
});

it('keeps the photos of a new note when the app closes, and gives them back after Cancel', async () => {
  const { journal, id } = await start();
  await journal.close();
  const url = `/game/${id}/write`;
  const first = await renderRouter('./src/app', { initialUrl: url });
  await press('Take a photo');
  expect(await screen.findByLabelText('Photo 1')).toBeTruthy();
  await act(async () => first.unmount());

  const app = await renderRouter('./src/app', { initialUrl: url });
  expect(await screen.findByLabelText('Photo 1')).toBeTruthy();
  await press('Cancel');
  await press('Go back to it');
  expect(await screen.findByLabelText('Photo 1')).toBeTruthy();
  await press('Take off photo 1');
  await waitFor(() => expect(screen.queryByLabelText('Photo 1')).toBeNull());
  await act(async () => app.unmount());
});

it('says that a finished to-do may help, and opens it', async () => {
  const { journal, id, add } = await start();
  await add('todo', 'Beat the priest');
  await add('discovery', 'Crypt door', { discoveryType: 'mystery', needs: 'After I beat the priest' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press((await screen.findAllByRole('checkbox', { name: /Beat the priest/ }))[0]);
  expect(await screen.findByText(/It may help in 1 spot you wrote down/)).toBeTruthy();
  await act(async () => app.unmount());
});

it('shows a photo of the controls and a pinned note on Welcome back, and zooms in', async () => {
  const { journal, id, add } = await start();
  await add('note', 'Never sell the lantern', { pinned: true });
  await add('todo', 'Buy oil', { pinned: true });
  await journal.photos.add(id, aboutControls, picture);
  await journal.sessions.add({
    id: 's',
    gameId: id,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: 'Got in',
    saveSlot: 'Slot 3',
    playedAt: '2026-01-01T12:00:00.000Z',
    minutes: 45,
  });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/start` });
  expect(await screen.findByText('Pinned')).toBeTruthy();
  expect(await screen.findByText('Never sell the lantern')).toBeTruthy();
  await press('Open Controls');
  await fireEvent.press(await screen.findByRole('imagebutton', { name: 'Photo of the controls' }));
  const zoomed = await screen.findByTestId('zoom-photo');
  await fireEvent(zoomed, 'layout', { nativeEvent: { layout: { width: 300, height: 500, x: 0, y: 0 } } });
  expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  await press('Zoom in');
  expect(screen.getByRole('button', { name: 'Zoom out' })).not.toBeDisabled();
  await press('Close');
  await waitFor(() => expect(screen.queryByTestId('zoom-photo')).toBeNull());
  await act(async () => app.unmount());
});

it('keeps the screen on only while the timer runs, and only when that is turned on', async () => {
  const { journal, id } = await start();
  await journal.playTime.start(id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/timer' });
  const row = await screen.findByRole('switch', { name: 'Keep the screen on while playing' });
  expect(mockAwake.on.size).toBe(0);
  await fireEvent.press(row);
  await waitFor(() => expect(mockAwake.on.size).toBe(1));
  await fireEvent.press(await screen.findByRole('switch', { name: 'Keep the screen on while playing' }));
  await waitFor(() => expect(mockAwake.on.size).toBe(0));
  await act(async () => app.unmount());
});
