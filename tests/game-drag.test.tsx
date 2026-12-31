import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { GestureResponderEvent, ViewInstance } from 'react-native';

import { SteadyScroll } from '@/components/page/scroll-position';
import { GameDragger, type GameDrop, type HeldLooks } from '@/components/library/drag/game-dragger';
import { turnBin } from '@/components/touch/trash-bin';
import { cardSpot, placeId } from '@/domain/basics/boxes';
import type { Game } from '@/domain/games/game';
import { sortGames, toLibraryOrder } from '@/domain/games/library';
import { buzz } from '@/state/haptics';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/state/haptics', () => ({ ...jest.requireActual('@/state/haptics'), buzz: jest.fn() }));
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());

beforeEach(() => turnBin(true));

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
  const row = {
    getBoundingClientRect: () => ({ x: 0, y, width: 400, height: 150 }),
  } as unknown as ViewInstance;
  const scrollBy = jest.fn();
  dragger.serve({
    onDrop: jest.fn(),
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy,
    isThere: () => true,
    top: () => null,
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
  });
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
  const felt = () =>
    jest
      .mocked(buzz)
      .mock.calls.splice(0)
      .map(([kind]) => kind);
  felt();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number, width: number, height: number) =>
    ({ getBoundingClientRect: () => ({ x, y, width, height }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  dragger.serve({
    onDrop: jest.fn(),
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy: jest.fn(),
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
  });
  const game = { id: 'a' } as GameDrop['game'];
  dragger.addCard('playing', 'a', view(150, 240, 90, 120));
  dragger.addArea('playing', 'row', view(0, 240, 400, 150));
  const across = jest.fn();
  dragger.addShelf('playing', across);
  dragger.addPlanner('playing', {
    plan: (_: unknown, __: unknown, { x }: { x: number }) => ({
      seats: [{ x: x > 300 ? 300 : 100, level: 0, up: 0 }],
      apart: false,
      spot: { id: 'b', side: 'after' },
      shifts: { b: { x: 20, y: 0 } },
    }),
    leave: () => ({}),
    poseOf: () => 'cover',
    show: () => undefined,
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
    plan: (held) => ({
      seats: held.map((_, index) => ({ x: index * 100, level: 0, up: 0 })),
      spot: null,
      shifts: {},
      apart: false,
    }),
    leave: () => ({}),
    poseOf: () => 'cover',
    show: () => undefined,
    onLift: jest.fn(),
    still: jest.fn(),
    besides: () => [null, null],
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
  // Another shelf takes them at once.
  expect(dragger.get()).toMatchObject({ over: { shelf: 'beaten' } });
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

it('sends a game back to its shelf by itself after Undo, and no others', () => {
  jest.useFakeTimers();
  const view = (y: number) =>
    ({ getBoundingClientRect: () => ({ x: 0, y, width: 80, height: 100 }) }) as unknown as ViewInstance;
  const game = (id: string) => ({ id, playState: 'playing' }) as unknown as Game;
  const box = { looks: {}, size: {}, pose: 'spine' } as unknown as HeldLooks;
  const dragger = new GameDragger();
  const put = (shelf: 'playing' | 'beaten', id: string, y: number) => {
    dragger.addCard(shelf, id, view(y));
    dragger.addBox(`${shelf}/${id}`, { game: game(id), from: shelf, box });
  };
  put('beaten', 'moved', 400);
  put('beaten', 'other', 400);
  dragger.settle(undefined);
  expect(dragger.get().trips).toEqual([]);
  dragger.remember();
  dragger.addBox('beaten/moved', null);
  put('playing', 'moved', 100);
  dragger.settle(undefined);
  expect(dragger.get().trips).toMatchObject([
    { id: 'moved', shelf: 'playing', at: { y: 400 }, to: { x: 40, y: 150 } },
  ]);
  // Its shelf still makes room.
  dragger.addCard('playing', 'moved', view(120));
  jest.advanceTimersByTime(100);
  expect(dragger.get().trips).toMatchObject([{ to: { x: 40, y: 170 } }]);
  dragger.comeHome('moved');
  expect(dragger.get().trips).toEqual([]);
  // One that can't get there never stays out of sight.
  dragger.remember();
  dragger.addBox('playing/moved', null);
  put('beaten', 'moved', 400);
  dragger.settle(undefined);
  expect(dragger.get().trips).toHaveLength(1);
  jest.advanceTimersByTime(2000);
  expect(dragger.get().trips).toEqual([]);
  jest.useRealTimers();
});

it('moves only the page or only the shelf in a corner', () => {
  jest.useFakeTimers();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number, width: number, height: number) =>
    ({ getBoundingClientRect: () => ({ x, y, width, height }) }) as unknown as ViewInstance;
  const [scrollBy, slideBy] = [jest.fn(), jest.fn()];
  const dragger = new GameDragger();
  dragger.serve({
    onDrop: jest.fn(),
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy,
    top: () => 200,
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
  });
  dragger.addCard('playing', 'a', view(100, 300, 90, 120));
  dragger.addArea('playing', 'row', view(0, 180, 400, 300));
  dragger.addShelf('playing', slideBy);
  dragger.touch(at(145, 360));
  dragger.lift({ id: 'a' } as GameDrop['game'], 'playing', {
    size: { width: 90, height: 120, depth: 34 },
    pose: 'cover',
  } as never);
  // A little over the top, and far over the side.
  dragger.move(at(395, 250));
  jest.advanceTimersByTime(300);
  expect(slideBy).toHaveBeenCalled();
  expect(scrollBy).not.toHaveBeenCalled();
  // The shelf goes on until the box leaves its side, also when the top is meant more by now.
  dragger.move(at(365, 200));
  jest.advanceTimersByTime(300);
  expect(scrollBy).not.toHaveBeenCalled();
  dragger.move(at(200, 200));
  jest.advanceTimersByTime(300);
  expect(scrollBy).toHaveBeenCalled();
  dragger.stop();
  jest.useRealTimers();
});

it('slides a shelf back and forth without having to pick the box up again', () => {
  jest.useFakeTimers();
  const at = (pageX: number) =>
    ({
      nativeEvent: { pageX, pageY: 300, touches: [{ pageX, pageY: 300 }] },
    }) as unknown as GestureResponderEvent;
  const view = (x: number, width: number) =>
    ({ getBoundingClientRect: () => ({ x, y: 240, width, height: 120 }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  dragger.serve({
    onDrop: jest.fn(),
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy: jest.fn(),
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
  });
  const game = { id: 'a' } as GameDrop['game'];
  // It stands against the left side already.
  dragger.addCard('playing', 'a', view(-5, 90));
  dragger.addArea('playing', 'row', view(0, 400));
  const steps: number[] = [];
  dragger.addShelf('playing', (by) => steps.push(by));
  const plan = jest.fn((_: unknown, __: unknown, { x }: { x: number }) => ({
    seats: [{ x: x > 240 ? 300 : 100, level: 0, up: 0 }],
    apart: false,
    spot: { id: 'b', side: x > 240 ? 'after' : 'before' },
    shifts: {},
  }));
  dragger.addPlanner('playing', {
    plan,
    leave: () => ({}),
    poseOf: () => 'cover',
    show: () => undefined,
    onLift: jest.fn(),
    still: jest.fn(),
    spotOf: () => null,
    onLand: jest.fn(),
  } as unknown as Parameters<GameDragger['addPlanner']>[1]);
  const slid = () => {
    jest.advanceTimersByTime(300);
    return steps.splice(0);
  };
  dragger.touch(at(40));
  dragger.lift(game, 'playing', { size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never);
  dragger.move(at(30));
  expect(slid()).toEqual([]);
  dragger.move(at(380));
  const right = slid();
  expect(right.every((by) => by > 0)).toBe(true);
  // It gets up to speed, and doesn't jump.
  expect(right[0]).toBeLessThan(right.at(-1)! / 2);
  // Back at the side where it began, and right of where it was picked up.
  dragger.move(at(41));
  const left = slid();
  expect(left.length).toBeGreaterThan(5);
  expect(left.every((by) => by < 0)).toBe(true);
  dragger.move(at(200));
  expect(slid()).toEqual([]);

  // On the line between two places it stays with the one it has. The middle is where the finger is.
  const side = () => dragger.get().over?.spot?.side;
  dragger.move(at(230));
  expect(side()).toBe('before');
  dragger.move(at(250));
  expect(side()).toBe('after');
  dragger.move(at(236));
  expect(side()).toBe('after');
  dragger.move(at(220));
  expect(side()).toBe('before');
  dragger.stop();
  jest.useRealTimers();
});

it('waits for a finger to be still before it picks up, so a slow swipe takes nothing along', () => {
  jest.useFakeTimers();
  const at = (pageX: number) =>
    ({
      nativeEvent: { pageX, pageY: 300, touches: [{ pageX, pageY: 300 }] },
    }) as unknown as GestureResponderEvent;
  const dragger = new GameDragger();
  const [pickUp, onBrief] = [jest.fn(), jest.fn()];
  dragger.touch(at(100));
  dragger.move(at(102));
  dragger.whenStill(pickUp, onBrief);
  expect(pickUp).toHaveBeenCalledTimes(1);

  dragger.touch(at(100));
  dragger.move(at(107));
  dragger.whenStill(pickUp, onBrief);
  dragger.move(at(114));
  jest.advanceTimersByTime(100);
  // The shelf takes the touch.
  dragger.stop();
  jest.advanceTimersByTime(500);
  expect(pickUp).toHaveBeenCalledTimes(1);

  dragger.touch(at(100));
  dragger.move(at(107));
  dragger.whenStill(pickUp, onBrief);
  jest.advanceTimersByTime(100);
  expect(pickUp).toHaveBeenCalledTimes(2);

  // Let go before that, it was a slow tap.
  dragger.touch(at(100));
  dragger.move(at(107));
  dragger.whenStill(pickUp, onBrief);
  dragger.release();
  expect(onBrief).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

it('adds up its steps, because iOS says where a list is only later, and stops at both ends', () => {
  jest.useFakeTimers();
  const scroll = new SteadyScroll('x');
  const report = (x: number) =>
    scroll.seen({
      contentOffset: { x, y: 0 },
      contentSize: { width: 1000, height: 100 },
      layoutMeasurement: { width: 400, height: 100 },
    });
  jest.advanceTimersByTime(1000);
  report(500);
  expect(scroll.by(40)).toBe(540);
  report(500);
  expect(scroll.by(40)).toBe(580);
  expect(scroll.by(400)).toBe(600);
  // Turning back works at once.
  expect(scroll.by(-10)).toBe(590);
  report(588);
  expect(scroll.current).toBe(590);
  jest.advanceTimersByTime(200);
  expect(scroll.current).toBe(588);
  expect(scroll.by(-900)).toBe(0);
  jest.useRealTimers();
});

/** A shelf, the shelf under it and the two spots, with one game to carry around between them. */
const carries = (more: Partial<Parameters<GameDragger['serve']>[0]> = {}) => {
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number, width = 90, height = 120) =>
    ({ getBoundingClientRect: () => ({ x, y, width, height }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  const [onDrop, onFlip, onRest, scrollBy, slide] = [jest.fn(), jest.fn(), jest.fn(), jest.fn(), jest.fn()];
  dragger.serve({
    onDrop,
    onFlip,
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy,
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
    ...more,
  });
  const box = { looks: {}, size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never;
  const game = { id: 'a', playState: 'playing' } as GameDrop['game'];
  dragger.addCard('playing', 'a', view(0, 300));
  dragger.addArea('playing', 'row', view(0, 300, 400));
  dragger.addArea('onHold', 'row', view(0, 500, 400));
  dragger.addShelf('playing', slide);
  dragger.addSpot('play', view(300, 60, 80, 80));
  dragger.addSpot('flip', view(200, 60, 80, 80));
  const carry = (x: number, y: number) => {
    dragger.touch(at(45, 360));
    dragger.lift(game, 'playing', box, { onRest });
    dragger.move(at(x, y));
  };
  return { dragger, carry, game, onDrop, onFlip, onRest, scrollBy, slide };
};

it('lands on another shelf at once, and turned in the hand it stands like that', () => {
  jest.useFakeTimers();
  const { dragger, carry, onDrop } = carries();
  carry(45, 560);
  dragger.release();
  expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ from: 'playing', to: 'onHold' }));
  dragger.stop();

  carry(45, 560);
  dragger.turnHeld();
  expect(dragger.get().held?.box?.pose).toBe('spine');
  dragger.release();
  expect(onDrop).toHaveBeenLastCalledWith(expect.objectContaining({ to: 'onHold', pose: 'spine' }));
  dragger.stop();
  jest.useRealTimers();
});

it('takes the box on the console or its little back by where the box is, not the finger', () => {
  jest.useFakeTimers();
  const { dragger, carry, game, onDrop, onFlip } = carries();
  // The finger is far under the console, and the upper part of the box lies over it.
  carry(340, 165);
  expect(dragger.get().spot).toBe('play');
  dragger.release();
  expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ to: 'stand' }));
  dragger.stop();

  carry(236, 150);
  expect(dragger.get().spot).toBe('flip');
  dragger.release();
  expect(onFlip).toHaveBeenCalledWith(game, 'playing', expect.anything());
  expect(onDrop).toHaveBeenCalledTimes(1);
  dragger.stop();

  // Not even a corner of it is on one.
  carry(45, 330);
  expect(dragger.get().spot).toBeNull();
  dragger.stop();
  jest.useRealTimers();
});

it('scrolls, slides and turns with a second finger while the first one holds the game', () => {
  jest.useFakeTimers();
  const { dragger, scrollBy, slide, game, onDrop } = carries();
  type Finger = { identifier: number; pageX: number; pageY: number };
  const finger = (identifier: number, pageX: number, pageY: number): Finger => ({ identifier, pageX, pageY });
  const event = (touches: Finger[], changedTouches = touches) =>
    ({ nativeEvent: { ...changedTouches[0], touches, changedTouches } }) as unknown as GestureResponderEvent;
  const hold = finger(1, 45, 360);
  const box = { looks: {}, size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never;
  const pose = () => dragger.get().held?.box?.pose;
  dragger.touch(event([hold]));
  dragger.lift(game, 'playing', box);

  const moves = (to: [number, number][]) => {
    const start = finger(2, 250, 400);
    dragger.otherDown(event([hold, start], [start]));
    for (const [x, y] of to) {
      jest.advanceTimersByTime(30);
      dragger.otherMoved(event([hold, finger(2, x, y)], [finger(2, x, y)]));
    }
    jest.advanceTimersByTime(200);
    expect(dragger.isStillDown(event([hold], [start]))).toBe(true);
    dragger.otherLeft(event([hold], [start]));
    jest.advanceTimersByTime(500);
  };
  // Up with the finger, on through the page.
  moves([[250, 380], [250, 350], [250, 310]]); // prettier-ignore
  expect(scrollBy.mock.calls.reduce((sum, [by]) => sum + by, 0)).toBeGreaterThan(50);
  expect(slide).not.toHaveBeenCalled();
  scrollBy.mockClear();
  // To the left, along the shelf under that finger.
  moves([[230, 400], [200, 400], [160, 400]]); // prettier-ignore
  expect(slide.mock.calls.reduce((sum, [by]) => sum + by, 0)).toBeGreaterThan(50);
  expect(scrollBy).not.toHaveBeenCalled();
  expect(pose()).toBe('cover');
  // A short tap turns it one step.
  const tap = finger(2, 250, 400);
  dragger.otherDown(event([hold, tap], [tap]));
  jest.advanceTimersByTime(60);
  dragger.otherLeft(event([hold], [tap]));
  expect(pose()).toBe('spine');
  expect(onDrop).not.toHaveBeenCalled();
  expect(dragger.get().held).not.toBeNull();
  dragger.stop();
  jest.useRealTimers();
});

it('turns the chosen game a step for each swipe, and leaves up and down to the page', () => {
  const { dragger } = carries();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  dragger.touch(at(45, 360));
  dragger.stillShelf('playing', true);
  expect(dragger.swiped(at(55, 360))).toBe(0);
  expect(dragger.swiped(at(80, 362))).toBe(1);
  expect(dragger.swiped(at(120, 362))).toBe(0);
  dragger.touch(at(45, 360));
  dragger.stillShelf('playing', true);
  expect(dragger.swiped(at(10, 362))).toBe(-1);
  dragger.touch(at(45, 360));
  dragger.stillShelf('playing', true);
  expect(dragger.swiped(at(75, 420))).toBe(0);
});

it('adds a game to a collection whose name it is held over, and leaves it where it is', () => {
  jest.useFakeTimers();
  const at = (pageX: number, pageY: number) =>
    ({ nativeEvent: { pageX, pageY, touches: [{ pageX, pageY }] } }) as unknown as GestureResponderEvent;
  const view = (x: number, y: number, width = 90, height = 120) =>
    ({ getBoundingClientRect: () => ({ x, y, width, height }) }) as unknown as ViewInstance;
  const dragger = new GameDragger();
  const [onDrop, onNamed, scrollBy] = [jest.fn(), jest.fn(), jest.fn()];
  const nameFor = (_: unknown, id: string) =>
    id === 'all' ? null : { label: 'RPGs', isIn: id === 'in:has' };
  dragger.serve({
    onDrop,
    onNamed,
    nameFor,
    onStay: jest.fn(),
    canPlace: () => true,
    scrollBy,
    toBin: () => ({ label: 'Delete', onDrop: jest.fn() }),
  });
  const box = { looks: {}, size: { width: 90, height: 120, depth: 34 }, pose: 'cover' } as never;
  const game = { id: 'a', playState: 'playing' } as GameDrop['game'];
  dragger.addCard('playing', 'a', view(0, 300));
  dragger.addArea('playing', 'row', view(0, 300, 400));
  dragger.addName('all', view(0, 100, 90, 44));
  dragger.addName('in:rpg', view(90, 100, 90, 44));
  const carry = (x: number, y: number) => {
    dragger.touch(at(45, 360));
    dragger.lift(game, 'playing', box);
    dragger.move(at(x, y));
  };
  carry(120, 120);
  expect(dragger.get().named).toEqual({ id: 'in:rpg', label: 'RPGs', isIn: false });
  expect(scrollBy).not.toHaveBeenCalled();
  dragger.release();
  expect(onNamed).toHaveBeenCalledWith([game], 'in:rpg');
  dragger.stop();

  // At the end of the row the names slide by, and one counts only once they rest.
  let more = 3;
  dragger.addNamesRow({ view: () => view(0, 100, 200, 44), slide: () => more-- > 0 });
  carry(170, 120);
  jest.advanceTimersByTime(40);
  expect(dragger.get().named).toBeNull();
  jest.advanceTimersByTime(700);
  expect(more).toBeLessThan(0);
  expect(dragger.get().named).toEqual({ id: 'in:rpg', label: 'RPGs', isIn: false });
  dragger.stop();
  dragger.addNamesRow(null);

  // One that has it already says so, and the page stays where it is.
  dragger.addName('in:has', view(180, 100, 90, 44));
  onNamed.mockClear();
  carry(200, 120);
  jest.advanceTimersByTime(700);
  expect(dragger.get().named).toEqual({ id: 'in:has', label: 'RPGs', isIn: true });
  expect(scrollBy).not.toHaveBeenCalled();
  dragger.release();
  expect(onNamed).not.toHaveBeenCalled();
  dragger.stop();

  // The one it came from has nothing to offer.
  carry(45, 120);
  expect(dragger.get().named).toBeNull();
  dragger.stop();
  expect(onDrop).not.toHaveBeenCalled();
  jest.useRealTimers();
});
