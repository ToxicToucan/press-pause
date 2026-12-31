import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry, sortEntries } from '@/domain/journal/entry';
import { discoveryTypes, type DiscoveryType } from '@/domain/journal/entry-kinds';
import { canSolve, findGroupIds, findGroups, groupOf, isFact } from '@/domain/journal/note-categories';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockCopy = jest.fn(async (_: string) => true);
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const pick = async (name: string) =>
  fireEvent.press((await screen.findAllByRole('checkbox', { name })).at(-1)!);
const choose = async (name: string) =>
  fireEvent.press((await screen.findAllByRole('radio', { name })).at(-1)!);
const openTab = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('tab', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

it('files each type in at most one section, and every section can be picked', () => {
  const filed = findGroupIds.flatMap((id) => [...findGroups[id].types]);
  expect(new Set(filed).size).toBe(filed.length);
  // Tapping a section saves its own id as the type.
  for (const id of findGroupIds) expect(Object.keys(discoveryTypes)).toContain(id);
  const find = (discoveryType: DiscoveryType | null) =>
    ({ ...blankEntry, kind: 'discovery', discoveryType }) as const;
  expect(groupOf(find('keyItem'))).toBe('item');
  expect(groupOf(find('lockedDoor'))).toBeNull();
  expect(groupOf(find(null))).toBeNull();
  expect(groupOf({ ...find('code'), tabId: 'mine' })).toBeNull();
  const state = (details: Partial<ReturnType<typeof find>>) => ({ ...find(null), doneAt: null, ...details });
  expect(isFact(state({ discoveryType: 'code' }))).toBe(true);
  expect(isFact(state({ discoveryType: 'code', needsReturn: true }))).toBe(false);
  expect(isFact(state({ discoveryType: 'puzzle' }))).toBe(false);
  // A plain note asks nothing, until it says what is missing.
  expect(canSolve(state({}))).toBe(false);
  expect(canSolve(state({ needs: 'A crank' }))).toBe(true);
  expect(canSolve({ ...state({ needs: 'A crank' }), kind: 'note' })).toBe(false);
});

it('moves a find between sections without losing anything else about it', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id } = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Moon dial',
    details: 'Turns at night',
    place: 'Mill',
    discoveryType: 'puzzle',
  });
  const before = (await journal.entries.find(id))!;
  await journal.entries.edit(id, { ...before, discoveryType: 'item' });
  const after = (await journal.entries.find(id))!;
  expect(after).toEqual({ ...before, discoveryType: 'item', updatedAt: after.updatedAt });
  const sorted = sortEntries([after]);
  expect(sorted.facts).toHaveLength(1);
  expect(sorted.discoveries).toHaveLength(0);
  await journal.close();
});

it('files notes from one form, copies a code and solves a puzzle', async () => {
  const seeded = await open();
  const { id: gameId } = await seeded.games.add({ title: 'Lantern Hollow' });
  await seeded.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  const back = () => waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}`));
  await screen.findByRole('button', { name: '+ Note' });
  // Codes aren't among the usual tabs, so there is none until there is a code.
  expect(screen.queryByRole('tab', { name: 'Codes' })).toBeNull();

  await press('+ Note');
  await type('Note text', '4172');
  await choose('Code');
  await type("What it's for", 'The mill gate');
  await press('Save');
  await back();
  await press('+ Note');
  await type('Note text', 'Moon dial');
  await choose('Puzzle');
  await press('Save');
  await back();

  await openTab('Codes, 1');
  await press('Copy 4172');
  expect(await screen.findByText('Copied')).toBeTruthy();
  expect(mockCopy).toHaveBeenCalledWith('4172');
  expect(screen.queryByRole('checkbox', { name: /4172/ })).toBeNull();
  await openTab('Puzzles, 1');
  await press('Solved: Moon dial');
  expect(await screen.findByText('Solved “Moon dial”')).toBeTruthy();
  await openTab(/^Journal/);

  // Some notes turn out to be a place or someone.
  await press('+ Note');
  await type('Note text', 'Old mill');
  await choose('Place');
  await press('Save');
  await back();
  await press('+ Note');
  await type('Note text', 'Ferryman');
  await choose('Character');
  await press('Save');
  await back();
  await press('+ Note');
  await type('Note text', 'ferryman');
  await choose('Character');
  await press('Save');
  expect(await screen.findByText('Ferryman is already in Characters.')).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open('b');
  expect((await after.places.list(gameId)).map(({ name }) => name)).toEqual(['Old mill']);
  expect((await after.people.list(gameId)).map(({ name }) => name)).toEqual(['Ferryman']);
  const saved = await after.entries.list(gameId);
  expect(saved).toHaveLength(2);
  expect(saved.find(({ text }) => text === '4172')).toMatchObject({
    discoveryType: 'code',
    details: 'The mill gate',
  });
  await after.close();
});
