import { impactAsync } from 'expo-haptics';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/entry';
import { dropSpot, fromParts, moveBox, movesFor, placeBox, setShown, toHomeBoxes } from '@/domain/boxes';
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

it('finds where a dragged box lands', () => {
  const frames = [
    { id: 'a', x: 0, y: 0, width: 100, height: 40 },
    { id: 'b', x: 0, y: 60, width: 100, height: 40 },
    { id: 'c', x: 120, y: 0, width: 100, height: 40 },
  ];
  expect(dropSpot(frames, { x: 50, y: 65 })).toEqual({ id: 'b', side: 'before' });
  expect(dropSpot(frames, { x: 50, y: 500 })).toEqual({ id: 'b', side: 'after' });
  expect(dropSpot(frames, { x: 150, y: 500 })).toEqual({ id: 'c', side: 'after' });
  // A single row only looks at left and right.
  expect(dropSpot(frames, { x: 190, y: 500 }, true)).toEqual({ id: 'c', side: 'after' });
  expect(dropSpot([], { x: 0, y: 0 })).toBeNull();
  const list = toHomeBoxes(null);
  expect(fromParts(placeBox(list, 'journal', { id: 'now', side: 'before' }))).toBe(
    'journal,now,pinned,queue,games',
  );
  expect(placeBox(list, 'now', { id: 'pinned', side: 'before' })).toBe(list);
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

  // Held, they all shut. What gets hidden stays in sight with a way back.
  await hold('Pinned');
  await waitFor(() => expect(screen.queryByText('Collections')).toBeNull());
  // Nothing around the X is one thing to VoiceOver, or it could reach neither the X nor the moves.
  for (let around = screen.getByLabelText('Hide Pinned').parent; around; around = around.parent)
    expect(around.props.accessible).not.toBe(true);
  await press('Hide Pinned');
  await press('Stop hiding Pinned');
  await press('Hide Pinned');
  expect(await screen.findByRole('button', { name: 'Stop hiding Pinned' })).toBeTruthy();
  await press('Done arranging');
  expect(await screen.findByText('Collections')).toBeTruthy();
  expect(screen.queryByText('Pinned')).toBeNull();
  await press('Show what is hidden: Pinned');
  await press('Stop hiding Pinned');

  // VoiceOver can't drag, so the title bar has the moves.
  await fireEvent(screen.getAllByRole('header', { name: /^More games/ }).at(-1)!, 'accessibilityAction', {
    nativeEvent: { actionName: 'Move up' },
  });
  // Held on a row, it is still the box that answers, and the row's page stays shut.
  await hold('Collections');
  expect(app.getPathname()).toBe('/');
  await press('Done arranging');
  await press('Minimize Your journal');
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
  await press('Done arranging');

  await act(async () => app.unmount());
  await renderRouter('./src/app', { initialUrl: '/more' });
  await fireEvent.press((await screen.findAllByRole('switch', { name: 'Buzz on taps and holds' })).at(-1)!);
  await waitFor(() =>
    expect(
      screen.getAllByRole('switch', { name: 'Buzz on taps and holds' }).at(-1)!.props.accessibilityState
        .checked,
    ).toBe(false),
  );
  await screen.unmount();
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByText('Your journal');
  buzz.mockClear();
  await hold('Your journal');
  expect(await screen.findByRole('button', { name: 'Done arranging' })).toBeTruthy();
  expect(buzz).not.toHaveBeenCalled();
});

it('minimizes and fills the page from the title bar, and keeps what was minimized', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'The bell rings twice' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  expect(await screen.findByText('The bell rings twice')).toBeTruthy();
  await press('Fill the screen with Journal');
  await waitFor(() => expect(screen.queryByText('Details')).toBeNull());
  expect(screen.getByText('The bell rings twice')).toBeTruthy();
  await press('Make Journal smaller');
  expect(await screen.findByText('Details')).toBeTruthy();

  // Minimizing a full box also brings the others back.
  await press('Fill the screen with Journal');
  await press('Minimize Journal');
  expect(await screen.findByText('Details')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('The bell rings twice')).toBeNull());
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.settings.get('closedBoxes')).toBe('game.journal');
  await after.close();
});

it('closes one shelf in the library and leaves the others', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/library' });
  await press('Minimize Playing');
  await waitFor(() => expect(screen.queryByText('Tidewatch')).toBeNull());
  expect(screen.getByText('Glass Orchard')).toBeTruthy();
  await press('Open Playing');
  expect(await screen.findByText('Tidewatch')).toBeTruthy();
  await act(async () => app.unmount());
});

it('hides a box with its X and brings it back, and tapping the title bar opens and shuts it', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await press('Hide Your journal');
  await waitFor(() => expect(screen.queryByText('Collections')).toBeNull());
  await press('Undo');
  expect(await screen.findByText('Collections')).toBeTruthy();

  await press('Hide Your journal');
  await press('Close this message');
  await waitFor(() => expect(screen.queryByText('Undo')).toBeNull());
  await press('Show what is hidden: Your journal');
  await press('Stop hiding Your journal');
  expect(await screen.findByRole('button', { name: 'Hide Your journal' })).toBeTruthy();

  await fireEvent.press(screen.getAllByText('Your journal').at(-1)!);
  await waitFor(() => expect(screen.queryByText('Collections')).toBeNull());
  await fireEvent.press(screen.getAllByText('Your journal').at(-1)!);
  expect(await screen.findByText('Collections')).toBeTruthy();

  // Two taps fill the page, and hiding it there leads back to the others.
  await fireEvent.press(screen.getAllByText('Your journal').at(-1)!);
  await fireEvent.press(screen.getAllByText('Your journal').at(-1)!);
  await waitFor(() => expect(screen.queryByText('Latest game')).toBeNull());
  await press('Hide Your journal');
  expect(await screen.findByText('Latest game')).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Stop hiding Your journal' })).toBeTruthy();
  await act(async () => app.unmount());
});
