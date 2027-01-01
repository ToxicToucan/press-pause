import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { findPages } from '@/domain/app/app-pages';
import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const last = async (role: 'button' | 'checkbox' | 'radio', name: string | RegExp) =>
  (await screen.findAllByRole(role, { name })).at(-1)!;
const press = async (name: string | RegExp) => fireEvent.press(await last('button', name));
const choose = async (name: string) => fireEvent.press(await last('radio', name));
const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));
const choices = () => screen.getAllByRole('radio').map((chip) => chip.props.accessibilityLabel as string);

async function setUp() {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  const tab = await journal.ownTabs.save(id, null, { name: 'Story', emoji: '📖' });
  const places: string[] = [];
  for (let at = 1; at <= 8; at += 1)
    places.push(await journal.places.add(id, { name: `Room ${at}`, parentId: null, notes: null }));
  await journal.entries.add({ ...blankEntry, gameId: id, kind: 'note', text: 'The bell rang twice' });
  await journal.close();
  return { id, tab, places };
}

it('puts the category a note starts in first, and leaves the row alone when another is tapped', async () => {
  const { id, tab } = await setUp();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/write?kind=note&tab=${tab}` });
  await screen.findByRole('radio', { name: 'Story', checked: true });
  const before = choices();
  expect(before.slice(0, 2)).toEqual(['Story', 'General']);
  await choose('Item');
  await screen.findByRole('radio', { name: 'Item', checked: true });
  expect(choices()).toEqual(before);
});

it('offers the picked place first, also when there are many', async () => {
  const { id, places } = await setUp();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/write?kind=note&place=${places[7]}` });
  await screen.findByRole('checkbox', { name: 'Room 8', checked: true });
  const rooms = () =>
    screen.getAllByRole('checkbox', { name: /^Room/ }).map((chip) => chip.props.accessibilityLabel);
  expect(rooms().slice(0, 2)).toEqual(['Room 8', 'Room 1']);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Room 3' }));
  await screen.findByRole('checkbox', { name: 'Room 3', checked: true });
  expect(rooms().slice(0, 4)).toEqual(['Room 8', 'Room 1', 'Room 2', 'Room 3']);
});

it('has everything about a game behind the button beside its status', async () => {
  const { id } = await setUp();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}?tab=person` });
  await press('More for Tidewatch');
  await press('Edit details');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/edit`));
});

it('shows a way to the actions of a note, and starts a to-do from Home', async () => {
  const { id } = await setUp();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('More actions for The bell rang twice');
  await press('Delete');
  await screen.findByText('Deleted “The bell rang twice”');
  await act(async () => router.dismissTo('/'));
  await press('Write a to-do for Tidewatch');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/write`));
  await screen.findByText('New to-do');
});

it('keeps Save in view once a form scrolls', async () => {
  const { id } = await setUp();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/rating` });
  expect(await screen.findAllByRole('button', { name: 'Save' })).toHaveLength(1);
  await fireEvent.scroll(await screen.findByLabelText('Review'), {
    nativeEvent: { contentOffset: { y: 400 } },
  });
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(2));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Save' })[1]);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
});

it('finds the settings from Search', async () => {
  await setUp();
  const app = await renderRouter('./src/app', { initialUrl: '/search' });
  await fireEvent.changeText(await screen.findByLabelText('Search your journal'), 'face id');
  await press('Lock and privacy');
  await waitFor(() => expect(app.getPathname()).toBe('/lock'));
});

it('finds pages by the start of a word, and only with enough letters', () => {
  expect(findPages('theme').map(({ path: page }) => page)).toEqual(['/colors']);
  expect(findPages('a')).toEqual([]);
  expect(findPages('zelda')).toEqual([]);
});

it.each([
  ['themes', '/colors'],
  ['colours', '/colors'],
  ['dark mode', '/colors'],
  ['fonts', '/look'],
  ['turn off the sounds', '/look'],
  ['voices', '/voice'],
  ['how do i back up', '/backup'],
  ['passwords', '/lock'],
  ['recover', '/deleted'],
  ['to do', '/to-dos'],
  ['privacy', '/privacy'],
  ['licenses', '/credits'],
])('finds "%s" in everyday words', (typed, page) => {
  expect(findPages(typed).map(({ path: found }) => found)).toContain(page);
});

it('shows no pages for words that only go around others', () => {
  for (const typed of ['how do i', 'turn off', 'turn off the']) expect(findPages(typed)).toEqual([]);
});
