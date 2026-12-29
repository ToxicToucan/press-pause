import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState } from 'react-native';

import { redirectSystemPath } from '@/app/+native-intent';
import type { Parcel } from '@/domain/files/shared-in';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

/** The folder that the share extension fills. */
const mockFolder = new Map<string, { parcel: Parcel; done: boolean }>();
jest.mock('@/state/files/share-files', () => ({
  canShareIn: true,
  readParcels: async () => [...mockFolder.values()].filter(({ done }) => !done).map(({ parcel }) => parcel),
  setParcelDone: (id: string, done: boolean) => {
    const found = mockFolder.get(id);
    if (found) found.done = done;
  },
}));
const mockRead = jest.fn();
jest.mock('@/state/pictures/photos', () => ({
  ...jest.requireActual('@/state/pictures/photos'),
  readSharedPicture: (...asked: unknown[]) => mockRead(...asked),
}));

let count = 0;
/** Another app shares something. */
function share(parts: Partial<Parcel>): string {
  const id = `parcel-${++count}`;
  const parcel = {
    id,
    at: count,
    pictures: [],
    url: null,
    title: null,
    text: null,
    ...parts,
  };
  mockFolder.set(id, { parcel, done: false });
  return id;
}

const appChanges = jest.spyOn(AppState, 'addEventListener');
const comeBack = () =>
  act(async () => {
    for (const [name, tell] of appChanges.mock.calls) if (name === 'change') tell('active');
  });

beforeEach(() => {
  mockFolder.clear();
  appChanges.mockClear();
  mockRead.mockReset().mockResolvedValue({ data: 'cGhvdG8=', width: 3, height: 4 });
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

async function fill<T>(write: (journal: Journal) => Promise<T>): Promise<T> {
  const journal = await openJournal(openNodeDriver(path()), fakeTools(`t${++count}`));
  const result = await write(journal);
  await journal.close();
  return result;
}
const twoGames = () =>
  fill(async (journal) => [
    await journal.games.add({ title: 'Lantern Hollow' }),
    await journal.games.add({ title: 'Tidewatch' }),
  ]);
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const isHome = () => waitFor(() => expect(screen).toHavePathname('/'));

it('opens by itself with a screenshot, asks which game, and saves it with a word about it', async () => {
  const [{ id }] = await twoGames();
  share({ pictures: ['file:///1.png', 'file:///2.heic'] });
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Which game?')).toBeTruthy();
  // Several at once can't be one map.
  expect(screen.queryByRole('checkbox', { name: 'Map' })).toBeNull();
  // A picture can't wait in Notes.
  expect(screen.queryByRole('button', { name: 'No game yet' })).toBeNull();
  await press(/^Lantern Hollow/);
  await fireEvent.changeText(await screen.findByLabelText('What it shows, if you like'), 'The bell tower');
  await press('Save');
  await isHome();
  expect(mockRead.mock.calls).toEqual([
    ['file:///1.png', undefined],
    ['file:///2.heic', undefined],
  ]);
  expect(await screen.findByText('Saved to Lantern Hollow, Photos')).toBeTruthy();
  const photos = () => fill((journal) => journal.photos.list(id));
  expect((await photos()).map(({ description }) => description)).toEqual([
    'The bell tower',
    'The bell tower',
  ]);
  // It is done with, so it doesn't come back.
  await comeBack();
  expect(screen).toHavePathname('/');
  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Saved to Lantern Hollow, Photos')).toBeNull());
  expect(await photos()).toEqual([]);
  await screen.unmount();
});

it('can make a map of one picture, and Undo takes it away', async () => {
  const [{ id }] = await twoGames();
  share({ pictures: ['file:///castle.png'] });
  await renderRouter('./src/app', { initialUrl: '/' });
  await press(/^Lantern Hollow/);
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Map' }));
  await fireEvent.changeText(await screen.findByLabelText('Which place or floor'), 'Castle 2F');
  await press('Save');
  await isHome();
  // Maps are kept larger than photos, so their small print can be read.
  expect(mockRead.mock.calls).toEqual([['file:///castle.png', 2400]]);
  expect(await screen.findByText('Saved to Lantern Hollow, Maps')).toBeTruthy();
  const maps = () => fill((journal) => journal.maps.list(id));
  expect((await maps()).map(({ name }) => name)).toEqual(['Castle 2F']);
  expect(await fill((journal) => journal.photos.list(id))).toEqual([]);
  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Saved to Lantern Hollow, Maps')).toBeNull());
  expect(await maps()).toEqual([]);
  await screen.unmount();
});

it('comes up when the app comes back, and puts a link with the game being played', async () => {
  const [, { id }] = await twoGames();
  await fill((journal) => journal.playTime.start(id));
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findAllByText(/Tidewatch/);
  expect(screen).toHavePathname('/');
  share({ url: 'https://youtu.be/abc', title: 'All bells in 5 minutes' });
  await comeBack();
  expect((await screen.findByLabelText('Name')).props.value).toBe('All bells in 5 minutes');
  await press('Save');
  await isHome();
  const links = await fill((journal) => journal.links.list(id));
  expect(links).toMatchObject([
    {
      kind: 'video',
      url: 'https://youtu.be/abc',
      label: 'All bells in 5 minutes',
      isMain: false,
    },
  ]);

  // The same one again is noticed, and not saved twice.
  share({ url: 'https://youtu.be/abc' });
  await comeBack();
  await press('Save');
  expect(await screen.findByText('Tidewatch already has this link.')).toBeTruthy();
  await press('Cancel');
  await isHome();
  expect(await fill((journal) => journal.links.list(id))).toHaveLength(1);
  await screen.unmount();
});

it('says no with Cancel, and Undo brings it back with what was typed', async () => {
  await twoGames();
  share({ text: 'The bell rings at noon' });
  await renderRouter('./src/app', { initialUrl: '/' });
  await press(/^Tidewatch/);
  await fireEvent.changeText(await screen.findByLabelText('Note'), 'The bell rings at noon, twice');
  await press('Cancel');
  await isHome();
  expect(await screen.findByText('Not saved')).toBeTruthy();
  await comeBack();
  expect(screen).toHavePathname('/');
  await press('Undo');
  await waitFor(() => expect(screen).toHavePathname('/shared'));
  await press('No game yet');
  expect((await screen.findByLabelText('Note')).props.value).toBe('The bell rings at noon, twice');
  await press('Save');
  await isHome();
  const thoughts = await fill((journal) => journal.inbox.list());
  expect(thoughts.map(({ text }) => text)).toEqual(['The bell rings at noon, twice']);
  await screen.unmount();
});

it('goes through several, the newest first', async () => {
  const [{ id }] = await twoGames();
  share({ text: 'First' });
  share({ text: 'Second' });
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('1 more after this')).toBeTruthy();
  await press(/^Lantern Hollow/);
  await press('Save');
  await waitFor(() => expect(screen.queryByText('1 more after this')).toBeNull());
  await press(/^Lantern Hollow/);
  await press('Save');
  await isHome();
  const entries = await fill((journal) => journal.entries.list(id));
  expect(entries.map(({ text }) => text).sort()).toEqual(['First', 'Second']);
  await screen.unmount();
});

it('adds a new game for it on the way', async () => {
  share({ url: 'https://example.com/guide', title: 'A guide' });
  await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname('/shared'));
  await press('Add a game');
  await fireEvent.changeText(await screen.findByLabelText('Game title'), 'Glass Orchard');
  await press(/^Save/);
  await waitFor(() => expect(screen).toHavePathname('/shared'));
  expect(await screen.findByRole('button', { name: 'Change game' })).toBeTruthy();
  await press('Save');
  await waitFor(() => expect(screen).toHavePathname('/'));
  const [game] = await fill((journal) => journal.games.list());
  expect(await fill((journal) => journal.links.list(game.id))).toMatchObject([
    { url: 'https://example.com/guide', kind: 'guide' },
  ]);
  await screen.unmount();
});

it('keeps a picture that did not open, and says what to do', async () => {
  const [{ id }] = await twoGames();
  mockRead.mockRejectedValue(new Error('broken'));
  const parcel = share({ pictures: ['file:///1.png'] });
  await renderRouter('./src/app', { initialUrl: '/' });
  await press(/^Lantern Hollow/);
  await press('Save');
  expect(await screen.findByText(/The picture didn’t open/)).toBeTruthy();
  expect(mockFolder.get(parcel)!.done).toBe(false);
  expect(await fill((journal) => journal.photos.list(id))).toEqual([]);
  await screen.unmount();
});

it('takes the link from the share sheet, once, and says so when nothing came', async () => {
  await twoGames();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findAllByText(/Tidewatch/);
  // A copy of the app without a shared folder gets the words in the link.
  const link =
    'gamejournal://shared?id=told-1&url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c&title=Bells%20%26%20keys';
  await act(async () => {
    expect(redirectSystemPath({ path: link, initial: false })).toBeNull();
  });
  await press(/^Tidewatch/);
  expect((await screen.findByLabelText('Name')).props.value).toBe('Bells & keys');
  expect(screen.getByText('https://example.com/a?b=1&c')).toBeTruthy();
  await press('Save');
  await isHome();
  await act(async () => void redirectSystemPath({ path: 'gamejournal://shared', initial: false }));
  expect(await screen.findByText('Nothing arrived')).toBeTruthy();
  await press('Close');
  await isHome();
  // At a cold start the journal opens first, and other links go on as before.
  expect(
    redirectSystemPath({
      path: 'gamejournal://memo?kind=mystery',
      initial: true,
    }),
  ).toBe('gamejournal://memo?kind=mystery');
  await screen.unmount();
});
