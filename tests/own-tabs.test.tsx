import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { isDrawn } from '@/components/ui/pixel-emoji';
import { emojiCode, readEmoji } from '@/domain/games/own-tab';
import { filingsFor } from '@/domain/journal/note-categories';
import { countTabs, tabIds, toTabOrder } from '@/domain/games/tabs';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const type = async (label: string, text: string) =>
  fireEvent.changeText((await screen.findAllByLabelText(label)).at(-1)!, text);

it('keeps the last emoji typed, and only its first part', () => {
  const read = (typed: string) => readEmoji(typed, isDrawn);
  expect(read('🗝🍳')).toBe('🍳');
  expect(read('❤️')).toBe('❤');
  expect(read('🧙🏽‍♀️')).toBe('🧙');
  expect(read('🏴‍☠️')).toBe('🏴');
  expect(read('abc')).toBeNull();
  expect(read('🇯🇵')).toBeNull();
  // Everything on a keyboard up to 2023 has a drawing.
  for (const emoji of '🗝⚔💀👾🐉🪄😂🫠') expect(isDrawn(emojiCode(emoji))).toBe(true);
});

it('holds any kind of entry, and gives them back when the tab goes', async () => {
  let journal = await open('a');
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const { id: otherId } = await journal.games.add({ title: 'Glass Orchard' });
  const { ownTabs, entries } = journal;
  const tabId = await ownTabs.save(gameId, null, { name: ' Recipes ', emoji: '🍳' });
  await expect(ownTabs.save(gameId, null, { name: 'recipes', emoji: '🍄' })).rejects.toThrow('already has');
  await expect(ownTabs.save(gameId, null, { name: 'Codes', emoji: '🍄' })).rejects.toThrow('already has');
  await expect(ownTabs.save(gameId, null, { name: ' ', emoji: '🍄' })).rejects.toThrow('name');
  expect(await ownTabs.list(otherId)).toEqual([]);
  expect(await ownTabs.fromOtherGames(otherId)).toEqual([{ name: 'Recipes', emoji: '🍳' }]);
  expect(await ownTabs.fromOtherGames(gameId)).toEqual([]);

  const soup = await entries.add({ gameId, kind: 'note', text: 'Fish soup', tabId });
  const herb = await entries.add({ gameId, kind: 'discovery', text: 'Odd herb', tabId });
  await expect(entries.add({ gameId: otherId, kind: 'note', text: 'Stew', tabId })).rejects.toThrow('tab');
  // It is in that tab instead of General.
  expect(countTabs(await entries.list(gameId), 0, 0, 0)).toMatchObject({ journal: 2, misc: 0 });
  await entries.edit(herb.id, { ...herb, text: 'Bitter herb' });

  const file = await journal.backup.create();
  const copy = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await copy.backup.restore(file);
  expect(await copy.ownTabs.list(gameId)).toEqual(await ownTabs.list(gameId));
  expect(await copy.entries.list(gameId)).toEqual(await entries.list(gameId));
  await copy.close();

  await ownTabs.remove(tabId);
  expect((await entries.list(gameId)).map((entry) => entry.tabId)).toEqual([null, null]);
  expect(await journal.trash.list()).toMatchObject([{ kind: 'tab', title: 'Recipes' }]);
  const twin = await ownTabs.save(gameId, null, { name: 'Recipes', emoji: '🍄' });
  await expect(journal.trash.restore('tab', tabId)).rejects.toThrow('that name');
  await ownTabs.remove(twin);
  await journal.trash.restore('tab', tabId);
  await journal.close();

  journal = await open('c');
  expect((await journal.entries.find(soup.id))?.tabId).toBe(tabId);
  await journal.ownTabs.remove(tabId);
  await journal.trash.eraseAll();
  expect(await journal.trash.list()).toEqual([]);
  expect(await journal.entries.list(gameId)).toHaveLength(2);
  await journal.ownTabs.save(gameId, null, { name: 'Recipes', emoji: '🍄' });
  await journal.games.remove(gameId);
  await journal.trash.eraseAll();
  expect((await journal.games.list()).map(({ id }) => id)).toEqual([otherId]);
  await journal.close();
});

it('makes a tab from the Tabs button, writes in it, and moves something there', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.entries.add({ gameId: id, kind: 'discovery', text: 'Blue powder' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Choose tabs');
  await press('+ New tab');
  await type('Tab name', 'Recipes');
  await type('Emoji', '🗝🍳');
  await press('Save');
  const tab = async (name: string) => (await screen.findAllByRole('tab', { name })).at(-1)!;
  expect(await tab('Recipes')).toBeSelected();
  await press('+ Note');
  expect((await screen.findAllByRole('radio', { name: 'Recipes' })).at(-1)!).toBeChecked();
  await type('Note text', 'Fish and herbs');
  await press('Save');
  expect(await tab('Recipes, 1')).toBeSelected();
  expect((await screen.findAllByText('Fish and herbs')).length).toBeGreaterThan(0);

  await fireEvent.press(await tab('Notes, 1'));
  await press(/^Blue powder/);
  await press('Edit');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Recipes' })).at(-1)!);
  await press('Save');
  await press('Back');
  await waitFor(() => expect(screen.getAllByRole('tab', { name: 'Recipes, 2' }).length).toBeGreaterThan(0));
  expect(app.getPathname()).toBe(`/game/${id}`);
  await act(async () => app.unmount());
});

it('moves tabs, turns them off and deletes them by holding one, with Undo', async () => {
  const usual = toTabOrder(null, ['mine']).map(({ id }) => id);
  expect(usual).toEqual([...tabIds, 'mine']);
  // A tab made later comes after the others the player made.
  expect(toTabOrder('mine,notes,journal', ['mine', 'new']).map(({ id }) => id)).toEqual(
    expect.arrayContaining([...tabIds, 'mine', 'new']),
  );

  let journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const recipes = await journal.ownTabs.save(id, null, { name: 'Recipes', emoji: '🍳' });
  await journal.entries.add({ gameId: id, kind: 'note', text: 'Fish soup', tabId: recipes });
  await journal.games.setTabs(id, 'item');
  await journal.close();

  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const names = () => screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel as string);
  await screen.findByRole('tab', { name: 'Recipes, 1' });
  const before = names();
  const doAction = async (tab: string, actionName: string) =>
    fireEvent(screen.getByRole('tab', { name: tab }), 'accessibilityAction', { nativeEvent: { actionName } });
  await doAction('Recipes, 1', 'Move left');
  await screen.findByText('Moved Recipes');
  await waitFor(() => expect(names().at(-2)).toBe('Recipes, 1'));
  await press('Undo');
  await waitFor(() => expect(names()).toEqual(before));

  // Holding one lets them all be moved, and a tap no longer opens one.
  await fireEvent(screen.getByRole('tab', { name: 'Items' }), 'longPress');
  await screen.findByRole('button', { name: 'Done moving tabs' });
  await fireEvent.press(screen.getByRole('tab', { name: 'Items' }));
  expect(screen.getByRole('tab', { name: /^Journal/ })).toBeSelected();
  expect(screen.queryByRole('button', { name: 'Turn off Journal' })).toBeNull();
  await press('Turn off Items');
  await waitFor(() => expect(names()).not.toContain('Items'));
  await press('Delete the Recipes tab');
  await waitFor(() => expect(names()).not.toContain('Recipes, 1'));
  await press('Undo');
  await waitFor(() => expect(names()).toContain('Recipes, 1'));
  await press('Done moving tabs');
  await screen.findByRole('button', { name: 'Choose tabs' });
  await screen.unmount();

  journal = await open('b');
  expect((await journal.entries.list(id))[0].tabId).toBe(recipes);
  expect((await journal.games.list())[0]).toMatchObject({ tabs: '-item' });
  await journal.close();
});

it('moves a note to another tab from its menu and keeps everything about it', async () => {
  let journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.ownTabs.save(id, null, { name: 'Recipes', emoji: '🍳' });
  const note = await journal.entries.add({ gameId: id, kind: 'note', text: 'Brass key', place: 'Pier' });
  await journal.close();

  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  const row = () => screen.findByRole('button', { name: /^Brass key/ });
  await fireEvent(await row(), 'longPress');
  await press('Move to...');
  expect(screen.queryByRole('button', { name: 'Pin to top' })).toBeNull();
  await press('Items');
  await screen.findByText('Moved “Brass key” to Items');
  await screen.findByRole('tab', { name: 'Items, 1' });
  await press('Undo');
  await waitFor(() => expect(screen.queryByRole('tab', { name: /^Items/ })).toBeNull());
  await fireEvent(await row(), 'longPress');
  await press('Move to...');
  await press('Recipes');
  await screen.findByRole('tab', { name: 'Recipes, 1' });
  await screen.unmount();

  journal = await open('b');
  const own = await journal.ownTabs.list(id);
  const [moved] = await journal.entries.list(id);
  expect(moved).toEqual({ ...note, tabId: own[0].id, updatedAt: moved.updatedAt });
  const labels = (entry: typeof moved) => filingsFor(entry, own).map(({ label }) => label);
  expect(labels(moved)).toEqual(['General', 'Codes', 'Items', 'Mysteries', 'Powers', 'Puzzles']);
  expect(labels({ ...moved, kind: 'todo', tabId: null })).toEqual(['Recipes']);
  const find = { ...moved, kind: 'discovery' as const, tabId: null };
  expect(labels(find)[0]).toBe('Codes');
  // Back in General it is a plain note, unless that would lose something.
  const misc = (entry: typeof moved) => filingsFor(entry, own)[0];
  expect(misc({ ...find, discoveryType: 'item' })).toMatchObject({
    label: 'General',
    filing: { kind: 'note' },
  });
  expect(misc({ ...find, discoveryType: 'item', solution: 'The cook did it' })).toMatchObject({
    label: 'General',
    filing: { kind: 'discovery' },
  });
  expect(labels({ ...find, discoveryType: 'keyItem' })).toEqual([
    'General',
    'Codes',
    'Mysteries',
    'Powers',
    'Puzzles',
    'Recipes',
  ]);
  await journal.close();
});
