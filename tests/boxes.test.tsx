import { impactAsync } from 'expo-haptics';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { fromParts, moveBox, movesFor, setShown, toHomeBoxes } from '@/domain/boxes';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  impactAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const hold = async (label: string) => fireEvent((await screen.findAllByText(label)).at(-1)!, 'longPress');

it('moves a box past the next one that shows, and keeps hidden ones', () => {
  const list = toHomeBoxes('pinned,-queue,games');
  expect(fromParts(list)).toBe('now,pinned,-queue,games,journal');
  const visible = ['pinned', 'games', 'journal'] as const;
  expect(fromParts(moveBox(list, 'games', 'up', visible))).toBe('now,games,pinned,-queue,journal');
  expect(fromParts(moveBox(list, 'pinned', 'down', visible))).toBe('now,-queue,games,pinned,journal');
  expect(fromParts(moveBox(list, 'journal', 'top', visible))).toBe('now,journal,pinned,-queue,games');
  expect(moveBox(list, 'pinned', 'up', visible)).toEqual(list);
  expect(movesFor('pinned', visible).map(({ to }) => to)).toEqual(['down']);
  expect(movesFor('journal', visible).map(({ to }) => to)).toEqual(['top', 'up']);
  expect(movesFor('queue', visible)).toEqual([]);
  expect(fromParts(setShown(list, 'queue', true))).toBe('now,pinned,queue,games,journal');
});

it('unpins on Home, and hides, closes and moves boxes by holding them', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Glass Orchard' });
  const todo = await journal.entries.add({ gameId, kind: 'todo', text: 'Find the bell', pinned: true });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Pinned')).toBeTruthy();
  await press('More actions for Find the bell');
  await press('Unpin');
  await waitFor(() => expect(screen.queryByText('Pinned')).toBeNull());
  await press('Undo');
  expect(await screen.findByText('Pinned')).toBeTruthy();

  await hold('Pinned');
  await press('Hide');
  await waitFor(() => expect(screen.queryByText('Find the bell')).toBeNull());
  await press('Show what is hidden: Pinned');
  await hold('Pinned');
  await press('Stop hiding');
  await waitFor(() => expect(screen.queryByText('Stop hiding')).toBeNull());

  await hold('More games');
  await press('Move up');
  await waitFor(() => expect(screen.queryByText('Move up')).toBeNull());
  // Held on a row, it is still the box that answers, and the row's page stays shut.
  await hold('Collections');
  expect(await screen.findByRole('button', { name: 'Collapse' })).toBeTruthy();
  expect(app.getPathname()).toBe('/');
  await press('Cancel');
  await hold('Your journal');
  await press('Collapse');
  await waitFor(() => expect(screen.queryByText('Collections')).toBeNull());
  await press('Your journal');
  expect(await screen.findByText('Collections')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.settings.get('homeBoxes')).toBe('now,games,pinned,queue,journal');
  expect((await after.entries.find(todo.id))?.pinned).toBe(true);
  await after.close();
});

it('deletes several photos of a game at once', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const owner = { personId: null, placeId: null, entryId: null };
  for (const data of ['YQ==', 'Yg==', 'Yw==']) {
    await journal.photos.add(gameId, owner, { data, width: 4, height: 3 });
  }
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  await fireEvent((await screen.findAllByLabelText('Photo 1')).at(-1)!, 'longPress');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Photo 3' }));
  await press('Delete 2 photos');
  expect(await screen.findByText('Deleted 2 photos')).toBeTruthy();
  await waitFor(() => expect(screen.queryByLabelText('Photo 2')).toBeNull());
  expect(await screen.findByLabelText('Photo 1')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.photos.list(gameId)).toHaveLength(1);
  expect(await after.trash.list()).toHaveLength(2);
  await after.close();
});

it('buzzes when something is held, unless that is turned off', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const buzz = jest.mocked(impactAsync);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByText('Your journal');
  buzz.mockClear();
  await hold('Your journal');
  expect(buzz).toHaveBeenCalledTimes(1);
  await press('Cancel');

  await act(async () => app.unmount());
  await renderRouter('./src/app', { initialUrl: '/more' });
  await fireEvent.press((await screen.findAllByRole('switch', { name: 'Buzz' })).at(-1)!);
  await waitFor(() =>
    expect(screen.getAllByRole('switch', { name: 'Buzz' }).at(-1)!.props.accessibilityState.checked).toBe(
      false,
    ),
  );
  await screen.unmount();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByText('Your journal');
  buzz.mockClear();
  await hold('Your journal');
  expect(await screen.findByRole('button', { name: 'Collapse' })).toBeTruthy();
  expect(buzz).not.toHaveBeenCalled();
});
