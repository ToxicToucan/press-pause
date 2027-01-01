import { impactAsync } from 'expo-haptics';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/journal/entry';
import {
  dropSpot,
  fromParts,
  makeCardRoom,
  makeRoom,
  moveBox,
  movesFor,
  placeBox,
  setShown,
  toParts,
  scrollToFollow,
  scrollToSee,
} from '@/domain/basics/boxes';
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

const five = ['now', 'pinned', 'queue', 'games', 'journal'] as const;
const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const hold = async (label: string) => fireEvent((await screen.findAllByText(label)).at(-1)!, 'longPress');

/** All of them on the page, where a new game has some in More. */
const everyBox = 'goals,stops,guides,journal,photos,status,rating,links,details,maps,-controls';

it('moves a box past the next one that shows, and keeps hidden ones', () => {
  const list = toParts('pinned,-queue,games', five);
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
  const list = toParts(null, five);
  expect(fromParts(placeBox(list, 'journal', { id: 'now', side: 'before' }))).toBe(
    'journal,now,pinned,queue,games',
  );
  expect(placeBox(list, 'now', { id: 'pinned', side: 'before' })).toBe(list);
});

it('opens a gap where a dragged box lands, and closes the one it left', () => {
  const frame = (id: string, y: number, height: number, x = 0) => ({ id, x, y, width: 100, height });
  const column = [frame('a', 0, 40), frame('b', 60, 60), frame('c', 140, 40), frame('d', 200, 40)];
  // Down past two of them, which move up by the held one and its gap.
  expect(makeRoom(column, 'a', { id: 'c', side: 'after' })).toEqual({
    others: { b: { x: 0, y: -60 }, c: { x: 0, y: -60 } },
    held: { x: 0, y: 140 },
  });
  expect(makeRoom(column, 'd', { id: 'b', side: 'before' })).toEqual({
    others: { b: { x: 0, y: 60 }, c: { x: 0, y: 60 } },
    held: { x: 0, y: -140 },
  });
  // Its own place, said in either way.
  const same = { others: {}, held: { x: 0, y: 0 } };
  expect(makeRoom(column, 'b', { id: 'a', side: 'after' })).toEqual(same);
  expect(makeRoom(column, 'b', { id: 'c', side: 'before' })).toEqual(same);
  // To the second column of a wide page.
  const wide = [...column, frame('e', 0, 40, 120), frame('f', 60, 40, 120)];
  expect(makeRoom(wide, 'b', { id: 'f', side: 'before' })).toEqual({
    others: { c: { x: 0, y: -80 }, d: { x: 0, y: -80 }, f: { x: 0, y: 80 } },
    held: { x: 120, y: 0 },
  });
  const row = [0, 50, 110].map((x, index) => ({
    id: 'abc'[index],
    x,
    y: 0,
    width: [40, 50, 30][index],
    height: 44,
  }));
  expect(makeRoom(row, 'c', { id: 'a', side: 'before' }, true)).toEqual({
    others: { a: { x: 40, y: 0 }, b: { x: 40, y: 0 } },
    held: { x: -110, y: 0 },
  });
});

it('moves covers on to the next place, also in the next row', () => {
  const covers = ['a', 'b', 'c', 'd'].map((id, index) => ({
    id,
    x: (index % 2) * 100,
    y: Math.floor(index / 2) * 150,
    width: 80,
    height: 130,
  }));
  expect(makeCardRoom(covers, 'a', { id: 'c', side: 'after' })).toEqual({
    b: { x: -100, y: 0 },
    c: { x: 100, y: -150 },
  });
  expect(makeCardRoom(covers, 'b', { id: 'a', side: 'after' })).toEqual({});
  // Gone to another shelf, and one that comes from there.
  expect(makeCardRoom(covers.slice(0, 2), 'a', null)).toEqual({ b: { x: -100, y: 0 } });
  expect(makeCardRoom(covers.slice(0, 2), 'new', { id: 'a', side: 'before' })).toEqual({
    a: { x: 100, y: 0 },
    b: { x: 100, y: 0 },
  });
  // Three beside each other, with the last row not full.
  const five = [0, 1, 2, 3, 4].map((at) => ({
    ...covers[0],
    id: String(at),
    x: (at % 3) * 100,
    y: at < 3 ? 0 : 150,
  }));
  expect(makeCardRoom(five, 'new', { id: '4', side: 'before' })).toEqual({ 4: { x: 100, y: 0 } });
});

it('opens the menu of a game in Up next when the finger stays', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setQueued(id, true);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/up-next' });
  await hold('Tidewatch');
  expect(await screen.findByRole('button', { name: 'Archive' })).toBeTruthy();
  await act(async () => app.unmount());
});

it('opens and shuts Pinned and Up next, and unpins from there', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const { id: next } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.saveQueue([next]);
  await journal.entries.add({ gameId, kind: 'todo', text: 'Find the bell', pinned: true });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  // Pinned waits to be opened, and stays open after that.
  await press('Open Pinned');
  await press('More actions for Find the bell');
  await press('Unpin');
  await waitFor(() => expect(screen.queryByText('Pinned')).toBeNull());
  await press('Undo');
  expect(await screen.findByText('Find the bell')).toBeTruthy();
  expect(screen.getAllByText('Glass Orchard')).toHaveLength(2);
  await press('Minimize Up next');
  await waitFor(() => expect(screen.getAllByText('Glass Orchard')).toHaveLength(1));
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.settings.get('closedBoxes')).toBe('library.pinned.open,library.upNext');
  await after.close();
});

it('switches the game in Continue playing without starting its timer', async () => {
  const journal = await open();
  const { id: first } = await journal.games.add({ title: 'Tidewatch' });
  const { id: second } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.setStatus(first, { playState: 'playing' });
  // The bookcase has the stand instead.
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const alone = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Switch game' })).toBeNull();
  await act(async () => alone.unmount());

  const later = await open();
  await later.games.setStatus(second, { playState: 'playing' });
  await later.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await press('Switch game');
  expect(await screen.findByRole('radio', { name: 'Tidewatch, Showing now' })).toBeTruthy();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Glass Orchard' }));
  expect(await screen.findByRole('button', { name: 'Open Glass Orchard' })).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.playTime.running()).toBeNull();
  expect(await after.settings.get('nowPicked')).toContain(second);
  await after.close();
});

it('opens the menu of the game in Continue playing by holding its cover', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  // The bookcase has the stand instead.
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent(await screen.findByRole('button', { name: 'Open Tidewatch' }), 'longPress');
  await press('Archive');
  expect(await screen.findByText('Archived Tidewatch')).toBeTruthy();
  await act(async () => app.unmount());
});

it('hides, closes and moves boxes by holding them', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('gameSections', everyBox);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  // Moving, they all shut. What is taken off is a line in More at once.
  await hold('Details');
  await press('Move boxes');
  // Nothing around the X is one thing to VoiceOver, or it could reach neither the X nor the moves.
  for (
    let around = (await screen.findByLabelText('Put Photos in More')).parent;
    around;
    around = around.parent
  )
    expect(around.props.accessible).not.toBe(true);
  await press('Put Photos in More');
  await press('Undo');
  await press('Put Photos in More');
  await press('Done arranging');
  expect(await screen.findByRole('button', { name: /^Open Photos/ })).toBeTruthy();
  expect(screen.queryByRole('header', { name: /^Photos/ })).toBeNull();

  // VoiceOver can't drag, so the title bar has the moves.
  await fireEvent(screen.getAllByRole('header', { name: /^Details/ }).at(-1)!, 'accessibilityAction', {
    nativeEvent: { actionName: 'Move up' },
  });
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.settings.get('gameSections')).toContain('-photos');
  await after.close();
});

it('lifts a held box, drags it when the finger moves, and opens its menu when it stays', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('gameSections', everyBox);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const title = () => screen.getAllByText('Details').at(-1)!;
  await screen.findByText('Details');
  const touch = (name: string, y: number) =>
    fireEvent(title(), name, { nativeEvent: { pageX: 50, pageY: y, touches: [{ pageX: 50, pageY: y }] } });

  // Let go without moving: the menu, and nothing was moved.
  await touch('touchStart', 100);
  await hold('Details');
  await touch('touchEnd', 100);
  await press('Change picture');
  await act(async () => router.back());

  // Moving shuts the others. Letting go opens them again.
  await screen.findByText('Details');
  await touch('touchStart', 100);
  await hold('Details');
  await touch('touchMove', 103);
  expect(screen.getAllByRole('button', { name: 'Minimize Photos' })).toBeTruthy();
  await touch('touchMove', 140);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Minimize Photos' })).toBeNull());
  expect(screen.queryByRole('button', { name: 'Done arranging' })).toBeNull();
  await touch('touchEnd', 140);
  expect(await screen.findByRole('button', { name: 'Minimize Photos' })).toBeTruthy();
  // It was dragged, so its menu never came.
  expect(screen.queryByRole('button', { name: 'Move boxes' })).toBeNull();
  await act(async () => app.unmount());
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
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('gameSections', everyBox);
  await journal.close();
  const buzz = jest.mocked(impactAsync);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByText('Details');
  buzz.mockClear();
  await hold('Details');
  expect(buzz).toHaveBeenCalledTimes(1);
  await press('Cancel');

  await act(async () => app.unmount());
  await renderRouter('./src/app', { initialUrl: '/look' });
  await fireEvent.press((await screen.findAllByRole('switch', { name: 'Buzz on taps and holds' })).at(-1)!);
  await waitFor(() =>
    expect(
      screen.getAllByRole('switch', { name: 'Buzz on taps and holds' }).at(-1)!.props.accessibilityState
        .checked,
    ).toBe(false),
  );
  await screen.unmount();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByText('Details');
  buzz.mockClear();
  await hold('Details');
  expect(await screen.findByRole('button', { name: 'Move boxes' })).toBeTruthy();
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
  await journal.games.setStatus(id, { playState: 'onHold' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await press('Minimize On hold');
  await waitFor(() => expect(screen.queryByText('Tidewatch')).toBeNull());
  expect(screen.getByText('Glass Orchard')).toBeTruthy();
  await press('Open On hold');
  expect(await screen.findByText('Tidewatch')).toBeTruthy();
  await act(async () => app.unmount());
});

it('hides a box with its X and brings it back, and tapping the title bar opens and shuts it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('gameSections', everyBox);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Put Photos in More');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Put Photos in More' })).toBeNull());
  await press('Undo');
  expect(await screen.findByRole('button', { name: 'Put Photos in More' })).toBeTruthy();

  await press('Put Photos in More');
  await press('Close this message');
  await waitFor(() => expect(screen.queryByText('Undo')).toBeNull());
  // A tap opens it over the page, and from there it can stay on it again.
  await press('Open Photos, None yet');
  await press('Keep Photos on the page');
  expect(await screen.findByRole('button', { name: 'Put Photos in More' })).toBeTruthy();

  await fireEvent.press(screen.getAllByText('Photos')[0]);
  expect(await screen.findByRole('button', { name: 'Open Photos' })).toBeTruthy();
  await fireEvent.press(screen.getAllByText('Photos')[0]);
  expect(await screen.findByRole('button', { name: 'Minimize Photos' })).toBeTruthy();

  // Two taps fill the page, and hiding it there leads back to the others.
  await fireEvent.press(screen.getAllByText('Photos')[0]);
  await fireEvent.press(screen.getAllByText('Photos')[0]);
  await waitFor(() => expect(screen.queryByText('Details')).toBeNull());
  await press('Put Photos in More');
  expect(await screen.findByText('Details')).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Open Photos, None yet' })).toBeTruthy();
  await act(async () => app.unmount());
});

test('the bar of a session stays off Home while Home shows that game', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  const { id: other } = await journal.games.add({ title: 'Iron Meridian' });
  await journal.playTime.start(other);
  await journal.settings.set('gameSections', everyBox);
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const bars = () => screen.queryAllByRole('button', { name: /^Session on, Iron Meridian/ }).length;
  await screen.findAllByRole('button', { name: /^Write a note for Iron Meridian/ });
  await waitFor(() => expect(bars()).toBe(0));

  await fireEvent.press((await screen.findAllByRole('tab', { name: 'Quick add' })).at(-1)!);
  await waitFor(() => expect(bars()).toBe(1));
  await fireEvent.press((await screen.findAllByRole('tab', { name: 'Home' })).at(-1)!);
  await waitFor(() => expect(bars()).toBe(0));

  // Another game in front, so the bar is the only place with the clock.
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Switch game' })).at(-1)!);
  await fireEvent.press((await screen.findAllByRole('radio', { name: /^Tidewatch/ })).at(-1)!);
  await waitFor(() => expect(bars()).toBe(1));
  await act(async () => app.unmount());
});

it('gives Now playing the buttons of every other window', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.playTime.start(id);
  // The bookcase has the stand instead.
  await journal.settings.set('libraryView', 'list');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const isOpen = () => screen.queryAllByRole('button', { name: 'Write a note for Tidewatch' }).length;
  const bars = () => screen.queryAllByRole('button', { name: /^Session on, Tidewatch/ }).length;
  await press('Minimize Now playing');
  await waitFor(() => expect(isOpen()).toBe(0));
  // The clock went with it, so the bar has it.
  await waitFor(() => expect(bars()).toBe(1));
  await press('Open Now playing');
  await waitFor(() => expect(isOpen()).toBe(1));
  await waitFor(() => expect(bars()).toBe(0));

  await press('Fill the screen with Now playing');
  await waitFor(() => expect(screen.queryByText('Glass Orchard')).toBeNull());
  expect(isOpen()).toBe(1);
  await press('Make Now playing smaller');
  expect(await screen.findByText('Glass Orchard')).toBeTruthy();
  expect(bars()).toBe(0);

  await press('Hide Now playing');
  await waitFor(() => expect(isOpen()).toBe(0));
  await press('Undo');
  await waitFor(() => expect(isOpen()).toBe(1));
  await press('Hide Now playing');
  await waitFor(() => expect(isOpen()).toBe(0));
  await press('Show Now playing');
  await waitFor(() => expect(isOpen()).toBe(1));

  await hold('Now playing');
  await press('More');
  await press('Archive');
  expect(await screen.findByText('Archived Tidewatch')).toBeTruthy();
  await act(async () => app.unmount());
});

it('gives the boxes of Options the same buttons and menu, without a way to hide one', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/more' });
  await screen.findByText('Collections');
  await press('Minimize Your games');
  await waitFor(() => expect(screen.queryByText('Collections')).toBeNull());
  for (const name of ['Settings', 'Your games', 'Backup and files', 'Help']) {
    expect(screen.queryByRole('button', { name: `Hide ${name}` })).toBeNull();
  }

  // Holding a row lifts its box, as on a game's page.
  await fireEvent(await screen.findByRole('button', { name: 'Backup and restore' }), 'longPress');
  expect(await screen.findByRole('button', { name: 'Full page' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
  await press('Full page');
  await press('Make Backup and files smaller');
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Make Backup and files smaller' })).toBeNull(),
  );

  const move = async (label: string, actionName: string) =>
    fireEvent(await screen.findByRole('header', { name: label }), 'accessibilityAction', {
      nativeEvent: { actionName },
    });
  await move('Help', 'Move to top');
  const titles = () => screen.getAllByRole('header').map((bar) => bar.props.accessibilityLabel);
  await waitFor(() => expect(titles().indexOf('Help')).toBeLessThan(titles().indexOf('Settings')));
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.settings.get('optionBoxes')).toBe('help,settings,games,files');
  expect(await after.settings.get('closedBoxes')).toBe('options.games');
  await after.close();
});

it('moves a page only as far as a text box needs to be above the keys', () => {
  const sight = { top: 100, bottom: 360 };
  expect(scrollToSee({ y: 120, height: 60 }, sight)).toBe(0);
  expect(scrollToSee({ y: 340, height: 60 }, sight)).toBe(40);
  // A box taller than the room keeps its start in sight.
  expect(scrollToSee({ y: 200, height: 500 }, sight)).toBe(100);
  expect(scrollToSee({ y: 80, height: 500 }, sight)).toBe(0);
});

it('follows the line that is said only when it gets close to the end, and leaves a reader who scrolled away', () => {
  const sight = { top: 100, bottom: 500 };
  const line = (y: number, height = 40) => ({ y, height });
  expect(scrollToFollow(line(150), null, sight)).toBe(0);
  expect(scrollToFollow(line(300), line(250), sight)).toBe(0);
  // Then it goes up to a quarter of the page, with the lines before it still over it.
  expect(scrollToFollow(line(390), line(340), sight)).toBe(190);
  expect(scrollToFollow(line(60), line(110), sight)).toBe(-140);
  // A line taller than the page starts at its top.
  expect(scrollToFollow(line(300, 900), line(250), sight)).toBe(200);
  // The line before was out of sight, so the player is reading something else.
  expect(scrollToFollow(line(560), line(510), sight)).toBe(0);
  expect(scrollToFollow(line(40), line(-20), sight)).toBe(0);
  // The first line is always looked up.
  expect(scrollToFollow(line(-400), null, sight)).toBe(-600);
});
