import { setTimeout as wait } from 'node:timers/promises';

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { GestureResponderEvent, ViewInstance } from 'react-native';

import { TreeDragger, type TreeSource } from '@/components/notepad/tree-drag';
import { turnBin } from '@/components/touch/trash-bin';
import { openNotes, sortEntries } from '@/domain/journal/entry';
import {
  foldersOf,
  inFolder,
  inGame,
  landingAt,
  movesOf,
  type Around,
  type Landing,
  type PageKind,
  type TreeLine,
} from '@/domain/writing/notepad';
import { blankPerson } from '@/domain/world/person';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));

/** The folders of a game, and its lines by what they say. */
async function look(journal: Journal, gameId: string) {
  const records = {
    entries: await journal.entries.list(gameId),
    people: await journal.people.list(gameId),
    places: await journal.places.list(gameId),
    maps: await journal.maps.list(gameId),
  };
  const own = await journal.ownTabs.list(gameId);
  const script = await journal.scripts.find(gameId);
  const ids = ['notes', 'code', 'mystery', 'person', 'place', 'script', ...own.map(({ id }) => id)];
  const folders = foldersOf(gameId, records, ids, ids, own, script.script?.parts);
  const around: Around = { ...records, folders, own };
  const folderLine = (label: string): TreeLine => {
    const { id } = folders.find((folder) => folder.label === label)!;
    return { key: inGame(gameId, id), gameId, folder: id, page: null };
  };
  const line = (title: string): TreeLine => {
    const folder = folders.find(({ pages }) => pages.some((page) => page.title === title))!;
    const page = folder.pages.find((one) => one.title === title)!;
    return { key: inFolder(inGame(gameId, folder.id), page), gameId, folder: folder.id, page };
  };
  const titles = (label: string) =>
    folders.find((folder) => folder.label === label)!.pages.map(({ title }) => title);
  const names = new Map(folders.flatMap(({ pages }) => pages.map(({ id, title }) => [id, title])));
  const drop = (held: string, over: TreeLine, side: 'before' | 'after' = 'after') =>
    landingAt(line(held), over, side, around);
  const orderOf = (landing: Landing | null) =>
    landing && 'order' in landing ? landing.order.map((id) => names.get(id)) : null;
  return { around, folders, folderLine, line, titles, drop, orderOf };
}

async function filled() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const add = (text: string, more: object = {}) =>
    journal.entries.add({ gameId, kind: 'note', text, ...more });
  const first = await add('Bell');
  const second = await add('Lamp');
  const third = await add('Mill');
  const code = await add('417', { kind: 'discovery', discoveryType: 'code' });
  const todo = await add('Oil it', { kind: 'todo' });
  return { journal, gameId, first, second, third, code, todo };
}

it('puts a note where it is dropped, in its own folder or another one, and Undo takes it back', async () => {
  const { journal, gameId, first, code } = await filled();
  let now = await look(journal, gameId);
  expect(now.titles('Notes')).toEqual(['Game notes', 'Mill', 'Lamp', 'Bell']);

  const landing = now.drop('Bell', now.line('Lamp'), 'before');
  expect(now.orderOf(landing)).toEqual(['Mill', 'Bell', 'Lamp']);
  // The gap opens where it really goes, and its own folder doesn't light up.
  expect(landing).toMatchObject({ into: null, gap: { id: now.line('Mill').key, side: 'after' } });
  const undo = await journal.entries.arrange(first.id, (landing as { order: string[] }).order);
  now = await look(journal, gameId);
  expect(now.titles('Notes')).toEqual(['Game notes', 'Mill', 'Bell', 'Lamp']);
  // The same order in the app, where its General box is this folder.
  const { entries } = now.around;
  const general = entries.filter(({ kind }) => kind === 'note');
  expect(openNotes(sortEntries(general, true), true).map(({ text }) => text)).toEqual([
    'Mill',
    'Bell',
    'Lamp',
  ]);
  expect(openNotes(sortEntries(general)).map(({ text }) => text)).toEqual(['Mill', 'Lamp', 'Bell']);
  // A new one still comes first.
  const { id: late } = await journal.entries.add({ gameId, kind: 'note', text: 'Tide' });
  expect((await look(journal, gameId)).titles('Notes')).toEqual([
    'Game notes',
    'Tide',
    'Mill',
    'Bell',
    'Lamp',
  ]);
  await journal.entries.remove(late);

  const filing = now.drop('Bell', now.line('417'));
  expect(filing).toMatchObject({
    does: 'arrange',
    into: now.folderLine('Codes').key,
    filing: { kind: 'discovery', discoveryType: 'code', tabId: null },
  });
  const back = await journal.entries.arrange(first.id, [code.id, first.id], {
    kind: 'discovery',
    discoveryType: 'code',
    tabId: null,
  });
  now = await look(journal, gameId);
  expect(now.titles('Codes')).toEqual(['417', 'Bell']);
  expect(now.titles('Notes')).toEqual(['Game notes', 'Mill', 'Lamp']);
  await back();
  expect((await look(journal, gameId)).titles('Notes')).toEqual(['Game notes', 'Mill', 'Bell', 'Lamp']);
  await undo();
  expect((await look(journal, gameId)).titles('Notes')).toEqual(['Game notes', 'Mill', 'Lamp', 'Bell']);
  await journal.close();
});

it('goes to the top of a folder with Move to, and back to its place with Undo', async () => {
  const { journal, gameId, first, second, third, code } = await filled();
  await journal.entries.arrange(first.id, [first.id, third.id, second.id]);
  await journal.entries.arrange(code.id, [code.id]);
  const filing = { kind: 'discovery', discoveryType: 'code', tabId: null } as const;
  await journal.entries.file(second.id, filing);
  expect((await look(journal, gameId)).titles('Codes')).toEqual(['Lamp', '417']);
  await journal.entries.file(second.id, { kind: 'note', discoveryType: null, tabId: null }, 3);
  expect((await look(journal, gameId)).titles('Notes')).toEqual(['Game notes', 'Bell', 'Mill', 'Lamp']);
  await journal.close();
});

it('keeps pinned ones on top and finished ones at the end, and refuses what makes no sense', async () => {
  const { journal, gameId, third, first } = await filled();
  await journal.entries.setPinned(third.id, true);
  await journal.entries.setDone(first.id, true);
  const recipes = await journal.ownTabs.save(gameId, null, { name: 'Recipes', emoji: '🥣' });
  await journal.people.add(gameId, {
    ...blankPerson,
    name: 'Mara',
  });
  const now = await look(journal, gameId);
  expect(now.titles('Notes')).toEqual(['Game notes', 'Mill', 'Lamp', 'Bell']);
  // Over the free page, which always comes first.
  const top = now.drop('Lamp', now.line('Game notes'));
  expect(now.orderOf(top)).toEqual(['Mill', 'Lamp', 'Bell']);
  expect(top?.gap).toEqual({ id: now.line('Mill').key, side: 'after' });
  const add = { ...now.folderLine('Notes'), key: 'add', isLast: true };
  expect(now.orderOf(now.drop('Mill', add))).toEqual(['Mill', 'Lamp', 'Bell']);

  expect(now.drop('Lamp', now.folderLine('Recipes'))).toMatchObject({
    filing: { tabId: recipes },
    gap: { id: now.folderLine('Recipes').key, side: 'after' },
  });
  // A to-do can go in a folder of the player's, and isn't a code. A note isn't a character.
  expect(now.drop('Oil it', now.folderLine('Recipes'))).not.toBeNull();
  expect(now.drop('Oil it', now.folderLine('Codes'))).toBeNull();
  expect(now.drop('Oil it', now.line('Lamp'))).toBeNull();
  expect(now.drop('Lamp', now.line('Mara'))).toBeNull();
  expect(now.drop('Lamp', now.folderLine('To-dos'))).toBeNull();
  expect(now.drop('Mara', now.folderLine('Notes'))).toBeNull();
  expect(now.drop('Lamp', { ...now.folderLine('Codes'), gameId: 'other' })).toBeNull();

  const { pages } = now.folders.find(({ id }) => id === 'notes')!;
  const moves = (title: string) => movesOf(pages, now.line(title).page!).map(({ label }) => label);
  expect([moves('Mill'), moves('Lamp'), moves('Bell')]).toEqual([[], [], []]);
  await journal.close();
});

it('puts a place inside another one, and never inside itself', async () => {
  const { journal, gameId } = await filled();
  const place = (name: string, parentId: string | null = null) =>
    journal.places.add(gameId, { name, parentId, notes: null });
  const castle = await place('Castle');
  const hall = await place('Hall', castle);
  const tower = await place('Tower');
  await place('Tower', hall);
  let now = await look(journal, gameId);
  const at = (id: string): TreeLine => {
    const page = now.folders.find((one) => one.id === 'place')!.pages.find((one) => one.id === id)!;
    return { key: `place/${id}`, gameId, folder: 'place', page };
  };
  const drop = (held: string, over: TreeLine) => landingAt(at(held), over, 'after', now.around);
  expect(drop(tower, at(castle))).toMatchObject({ does: 'putInside', placeId: castle, gap: null });
  expect(drop(castle, at(hall))).toBeNull();
  // It is there already, or something with its name is.
  expect(drop(hall, at(castle))).toBeNull();
  expect(drop(tower, at(hall))).toBeNull();
  expect(drop(hall, now.folderLine('Maps'))).toMatchObject({ placeId: null });

  await journal.hidden.set(gameId, 'place', tower, { parts: ['name'], label: null });
  await journal.places.move(tower, castle);
  now = await look(journal, gameId);
  expect(now.around.places.find(({ id }) => id === tower)?.parentId).toBe(castle);
  expect((await journal.places.reveal(gameId, tower))?.name).toBe('Tower');
  await expect(journal.places.move(castle, hall)).rejects.toThrow('inside itself');
  await journal.close();
});

it('drags, opens a shut folder it waits over, and opens the menu when the finger stays', () => {
  jest.useFakeTimers();
  const view = (y: number, height = 44) =>
    ({ getBoundingClientRect: () => ({ x: 0, y, width: 260, height }) }) as unknown as ViewInstance;
  const at = (x: number, y: number) =>
    ({
      nativeEvent: { pageX: x, pageY: y, touches: [{ pageX: x, pageY: y }] },
    }) as unknown as GestureResponderEvent;
  const page = (kind: PageKind, id: string) => ({ kind, id, title: id, depth: 0, isDone: false, rank: 0 });
  const thought: TreeLine = {
    key: 'thought',
    gameId: null,
    folder: 'no-game',
    page: page('thought', 'a'),
  };
  const game: TreeLine = { key: 'game', gameId: 'game', folder: null, page: null };
  const drops: Landing[] = [];
  const binned = jest.fn();
  const source: TreeSource = {
    around: null,
    onDrop: (_, landing) => drops.push(landing) > 0,
    onStay: jest.fn(),
    toBin: () => ({ label: 'Delete', onDrop: binned }),
  };
  const host = { unfold: jest.fn(), scrollBy: jest.fn() };
  const dragger = new TreeDragger();
  dragger.serve(host);
  dragger.setArea(view(0, 600));
  dragger.addSource(null, source);
  dragger.addLine({ line: game, label: 'Tidewatch', isShut: true, view: view(100) });
  dragger.addLine({ line: thought, label: 'a', isShut: false, view: view(300) });

  dragger.touch(at(50, 320));
  dragger.lift(thought, 'a');
  dragger.move(at(52, 322));
  jest.advanceTimersByTime(1000);
  expect(source.onStay).toHaveBeenCalledTimes(1);

  dragger.lift(thought, 'a');
  dragger.move(at(52, 120));
  expect(dragger.get().landing).toMatchObject({ does: 'giveGame', gameId: 'game', into: 'game' });
  expect(dragger.intoLabel()).toBe('Tidewatch');
  expect(host.unfold).not.toHaveBeenCalled();
  jest.advanceTimersByTime(800);
  expect(host.unfold).toHaveBeenCalledTimes(1);
  // Beside the folders it goes nowhere, and near the top they scroll.
  dragger.move(at(400, 120));
  jest.advanceTimersByTime(50);
  expect(dragger.get().landing).toBeNull();
  expect(host.scrollBy).not.toHaveBeenCalled();
  dragger.move(at(50, 10));
  jest.advanceTimersByTime(50);
  expect(host.scrollBy).toHaveBeenCalledWith(-12);
  dragger.release();
  expect(drops).toHaveLength(1);
  expect(dragger.get().isLanding).toBe(true);
  dragger.settle();
  expect(dragger.get().held).toBeNull();

  dragger.bin.setTarget(view(700, 70));
  turnBin(true);
  dragger.lift(thought, 'a');
  dragger.move(at(150, 400));
  dragger.move(at(150, 730));
  dragger.release();
  expect(binned).toHaveBeenCalledTimes(1);
  expect(drops).toHaveLength(1);
  jest.useRealTimers();
});

it('opens the same menu as elsewhere from a held page, and moves one for VoiceOver', async () => {
  const { journal, gameId } = await filled();
  await journal.inbox.add('Which game was this?');
  await journal.settings.set('notepadPage', `${gameId} notes/${gameId}`);
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/notepad?game=${gameId}&tab=notes` });
  const row = async (name: string | RegExp) => (await screen.findAllByRole('button', { name })).at(-1)!;
  /** What the journal says once it is saved. */
  const titles = async () => {
    await act(() => wait(100));
    const after = await open('later');
    const found = (await look(after, gameId)).titles('Notes');
    await after.close();
    return found;
  };
  const turn = async (name: string, actionName: string) =>
    fireEvent(await row(name), 'accessibilityAction', { nativeEvent: { actionName } });

  await turn('Lamp', 'Move up');
  expect(await screen.findByText('Moved “Lamp”')).toBeTruthy();
  expect(await titles()).toEqual(['Game notes', 'Lamp', 'Mill', 'Bell']);
  await fireEvent.press(await row('Undo'));
  expect(await titles()).toEqual(['Game notes', 'Mill', 'Lamp', 'Bell']);

  await fireEvent(await row('Lamp'), 'longPress');
  await fireEvent.press(await row('Move to...'));
  await fireEvent.press(await row('Codes'));
  expect(await screen.findByText('Moved “Lamp” to Codes')).toBeTruthy();
  expect(await titles()).toEqual(['Game notes', 'Mill', 'Bell']);

  await fireEvent.press(await row(/^No game yet/));
  await turn('Which game was this?', 'menu');
  expect(await row('Move to a game')).toBeTruthy();
  await fireEvent.press(await row('Delete'));
  expect(await screen.findByText('Deleted')).toBeTruthy();
  await act(async () => undefined);
  expect(screen.queryByText('Which game was this?')).toBeNull();
});
