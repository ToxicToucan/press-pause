import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { GestureResponderEvent, ViewInstance } from 'react-native';

import { GameDragger, type GameDrop } from '@/components/game-drag';
import { cardSpot, placeId } from '@/domain/boxes';
import { sortGames, toLibraryOrder } from '@/domain/library';
import { buzz } from '@/state/feel';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/state/feel', () => ({ ...jest.requireActual('@/state/feel'), buzz: jest.fn() }));
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());

it('finds the place between covers in rows, and between lines of a list', () => {
  const covers = ['a', 'b', 'c', 'd'].map((id, index) => ({
    id,
    x: (index % 2) * 100,
    y: Math.floor(index / 2) * 150,
    width: 80,
    height: 130,
  }));
  expect(cardSpot(covers, { x: 90, y: 200 })).toEqual({ id: 'c', side: 'after' });
  expect(cardSpot(covers, { x: 110, y: 20 })).toEqual({ id: 'b', side: 'before' });
  const lines = ['a', 'b'].map((id, index) => ({ id, x: 0, y: index * 60, width: 300, height: 50 }));
  expect(cardSpot(lines, { x: 290, y: 62 })).toEqual({ id: 'b', side: 'before' });
  expect(cardSpot([], { x: 0, y: 0 })).toBeNull();
  expect(placeId(['a', 'b', 'c'], 'c', { id: 'a', side: 'after' })).toEqual(['a', 'c', 'b']);
  expect(placeId(['a', 'b'], 'new', { id: 'a', side: 'before' })).toEqual(['new', 'a', 'b']);
});

it('keeps the order made by hand, with games added since in front', async () => {
  const journal = await open();
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard', 'Iron Meridian', 'Quiet Line'])
    ids.push((await journal.games.add({ title })).id);
  const order = toLibraryOrder([ids[2], 'gone', ids[0]].join());
  const titles = sortGames(await journal.games.list(), 'custom', order).map(({ title }) => title);
  expect(titles.slice(2)).toEqual(['Iron Meridian', 'Tidewatch']);
  expect(titles.slice(0, 2).sort()).toEqual(['Glass Orchard', 'Quiet Line']);
  await journal.close();
});

it('drags a game to another shelf, and opens its menu when the finger stays', async () => {
  jest.useFakeTimers();
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  const [game] = await journal.games.list();
  await journal.close();
  const view = (y: number, height: number) =>
    ({ getBoundingClientRect: () => ({ x: 0, y, width: 300, height }) }) as unknown as ViewInstance;
  const at = (x: number, y: number) =>
    ({
      nativeEvent: { pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }] },
    }) as unknown as GestureResponderEvent;
  const drops: GameDrop[] = [];
  const binned: string[] = [];
  const onStay = jest.fn();
  const dragger = new GameDragger();
  dragger.serve({
    onDrop: (drop) => drops.push(drop),
    onStay,
    canPlace: (from, to) => from === to,
    scrollBy: () => undefined,
    toBin: (held, from) => ({ label: 'Delete', onDrop: () => binned.push(`${held.title} ${from}`) }),
  });
  dragger.addCard('playing', game.id, view(240, 100));
  dragger.addArea('playing', 'head', view(200, 40));
  dragger.addArea('playing', 'row', view(240, 100));
  dragger.addArea('beaten', 'head', view(340, 40));
  // On iOS a heading can say where it was before. It has a row, so the row counts.
  dragger.addArea('onHold', 'head', view(-300, 40));
  dragger.addArea('onHold', 'row', view(420, 100));

  dragger.touch(at(50, 250));
  dragger.lift(game, 'playing');
  dragger.move(at(52, 252));
  jest.advanceTimersByTime(1000);
  expect(onStay).toHaveBeenCalledTimes(1);
  dragger.release();

  dragger.touch(at(50, 250));
  dragger.lift(game, 'playing');
  dragger.release();
  expect(onStay).toHaveBeenCalledTimes(2);

  dragger.touch(at(50, 250));
  dragger.lift(game, 'playing');
  dragger.move(at(50, 360));
  jest.advanceTimersByTime(1000);
  expect(dragger.get().over).toEqual({ shelf: 'beaten', spot: null });
  dragger.move(at(50, 400));
  expect(dragger.get().over).toEqual({ shelf: 'onHold', spot: null });
  dragger.move(at(50, 360));
  dragger.release();
  expect(onStay).toHaveBeenCalledTimes(2);
  expect(drops).toEqual([{ game, from: 'playing', to: 'beaten', spot: null }]);

  // A call or a swipe from the edge takes the touch: nothing is dropped.
  dragger.lift(game, 'playing');
  dragger.move(at(50, 200));
  dragger.stop();
  dragger.release();
  expect(drops).toHaveLength(1);

  // Passing over the bin does nothing. Letting go there only does what the bin says.
  dragger.bin.setTarget(view(700, 70));
  dragger.lift(game, 'playing');
  dragger.move(at(50, 360));
  dragger.move(at(150, 730));
  expect(dragger.bin.get()).toMatchObject({ isOver: true, shown: { label: 'Delete' } });
  dragger.move(at(50, 360));
  expect(dragger.bin.get().isOver).toBe(false);
  dragger.move(at(150, 730));
  expect(dragger.get().over).toBeNull();
  dragger.release();
  expect(binned).toEqual(['Tidewatch playing']);
  expect(drops).toHaveLength(1);
  expect(dragger.bin.get().shown).toBeNull();
  jest.useRealTimers();
});

it('moves a game for VoiceOver, sorts by Custom from then on, and can undo both', async () => {
  const journal = await open();
  const { id: first } = await journal.games.add({ title: 'Glass Orchard' });
  const { id: second } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent(
    (await screen.findAllByRole('button', { name: /^Glass Orchard,/ })).at(-1)!,
    'accessibilityAction',
    {
      nativeEvent: { actionName: 'Move later' },
    },
  );
  expect(await screen.findByText('Moved Glass Orchard. Sort is Custom now')).toBeTruthy();
  const saved = async () => {
    const after = await open();
    const found = [await after.settings.get('librarySort'), await after.settings.get('libraryOrder')];
    await after.close();
    return found;
  };
  expect(await saved()).toEqual(['custom', `${second},${first}`]);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Undo' }).at(-1)!);
  await waitFor(async () => expect(await saved()).toEqual(['lastPlayed', '']));
  await act(async () => app.unmount());
});

it('keeps the page where it is when the shelf above the one a game was put on goes away', () => {
  const dragger = new GameDragger();
  let y = 500;
  const row = { getBoundingClientRect: () => ({ x: 0, y, width: 400, height: 150 }) } as unknown as ViewInstance;
  const scrollBy = jest.fn();
  dragger.serve({ onDrop: jest.fn(), onStay: jest.fn(), canPlace: () => true, scrollBy, isThere: () => true, top: () => null, toBin: () => ({ label: 'Delete', onDrop: jest.fn() }) });
  dragger.addArea('onHold', 'row', row);
  const game = { id: 'a' } as GameDrop['game'];
  const land = (from: GameDrop['from'], to: number) => {
    dragger.drop({ game, from, to: 'onHold', spot: null });
    dragger.state = { ...dragger.state, isLanding: true };
    y = to;
    dragger.settle(() => true);
  };
  land('playing', 180);
  expect(scrollBy.mock.calls).toEqual([[-320]]);
  // On its own shelf nothing goes away.
  land('onHold', 200);
  expect(scrollBy).toHaveBeenCalledTimes(1);
});

it('buzzes lightly for each step of moving a box, and slides a shelf once the box touches its side', () => {
  jest.useFakeTimers();
  const felt = () => jest.mocked(buzz).mock.calls.splice(0).map(([kind]) => kind);
  felt();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number, width: number, height: number) =>
    ({ getBoundingClientRect: () => ({ x, y, width, height }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  dragger.serve({ onDrop: jest.fn(), onStay: jest.fn(), canPlace: () => true, scrollBy: jest.fn(), toBin: () => ({ label: 'Delete', onDrop: jest.fn() }) });
  const game = { id: 'a' } as GameDrop['game'];
  dragger.addCard('playing', 'a', view(150, 240, 90, 120));
  dragger.addArea('playing', 'row', view(0, 240, 400, 150));
  const across = jest.fn();
  dragger.addShelf('playing', across);
  dragger.addPlanner('playing', {
    plan: (_: unknown, __: unknown, { x }: { x: number }) => ({
      seats: [{ x: x > 300 ? 300 : 100, level: 0 }],
      apart: false,
      spot: { id: 'b', side: 'after' },
      shifts: { b: { x: 20, y: 0 } },
    }),
    leave: () => ({}),
    poseOf: () => 'cover',
    onLift: jest.fn(),
    still: jest.fn(),
    spotOf: () => ({ x: 300, y: 300 }),
    onLand: jest.fn(),
  } as unknown as Parameters<GameDragger['addPlanner']>[1]);
  dragger.touch(at(195, 300));
  dragger.lift(game, 'playing', { size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never);
  expect(felt()).toEqual(['hold']);

  // Its right side is at 395 of 400, however close the finger is.
  dragger.move(at(350, 300));
  jest.advanceTimersByTime(200);
  expect(across).not.toHaveBeenCalled();
  expect(felt()).toEqual(['pick']);
  dragger.move(at(370, 300));
  jest.advanceTimersByTime(200);
  expect(across.mock.calls.every(([by]) => by > 0)).toBe(true);
  expect(across).toHaveBeenCalled();

  dragger.release();
  dragger.arrive('a');
  expect(felt()).toEqual(['tick']);
  dragger.stop();
  jest.useRealTimers();
});

it('takes every selected box along as soon as the finger moves, and lands them one by one', () => {
  jest.useFakeTimers();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number) =>
    ({ getBoundingClientRect: () => ({ x, y, width: 90, height: 120 }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  const onDropMany = jest.fn();
  const manyBin = jest.fn();
  dragger.serve({
    onDrop: jest.fn(),
    onDropMany,
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy: jest.fn(),
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
    manyToBin: () => ({ label: 'Delete', onDrop: manyBin }),
  });
  const box = { looks: {}, size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never;
  const games = ['a', 'b', 'c'].map((id) => ({ id, playState: 'playing' }) as GameDrop['game']);
  games.forEach((game, index) => {
    dragger.addCard('playing', game.id, view(index * 100, 240));
    dragger.addBox(`playing/${game.id}`, { game, from: 'playing', box });
  });
  dragger.addArea('beaten', 'row', view(0, 500));
  const landed: string[] = [];
  dragger.addPlanner('beaten', {
    plan: (held) => ({ seats: held.map((_, index) => ({ x: index * 100, level: 0 })), spot: null, shifts: {}, apart: false }),
    leave: () => ({}),
    poseOf: () => 'cover',
    onLift: jest.fn(),
    still: jest.fn(),
    spotOf: ({ x }) => ({ x, y: 550 }),
    onLand: (_, id) => landed.push(id),
  });
  const start = () => {
    dragger.touch(at(145, 300));
    expect(dragger.begins(at(148, 300))).toBe(false);
    expect(dragger.begins(at(145, 330))).toBe(true);
    dragger.lift(games[1], 'playing', box, { among: games, pops: false });
  };
  start();
  // The one under the finger is on top, and the others come after it.
  expect(dragger.get().held?.mates.map(({ game }) => game.id)).toEqual(['a', 'c']);
  dragger.move(at(145, 550));
  expect(dragger.wasDrag).toBe(true);
  dragger.release();
  expect(onDropMany).toHaveBeenCalledWith({ games, from: 'playing', to: 'beaten', spot: null, apart: false });
  dragger.settle(() => true);
  for (const id of ['b', 'a', 'a']) dragger.arrive(id);
  expect(dragger.get().held).not.toBeNull();
  dragger.arrive('c');
  expect(landed).toEqual(['b', 'a', 'c']);
  expect(dragger.get().held).toBeNull();

  // All of them go in the bin.
  dragger.bin.setTarget(view(0, 700));
  start();
  dragger.move(at(145, 400));
  dragger.move(at(45, 760));
  dragger.release();
  expect(manyBin).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1000);
  expect(dragger.get().held).toBeNull();

  // Let go at once without moving, it was only a slow tap.
  const onBrief = jest.fn();
  dragger.touch(at(145, 300));
  dragger.lift(games[1], 'playing', box, { onBrief });
  dragger.release();
  expect(onBrief).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});
