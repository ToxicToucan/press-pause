import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { act, userEvent } from '@testing-library/react-native';

import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => undefined),
  VoiceQuality: { Default: 'Default', Enhanced: 'Enhanced' },
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'a', name: 'Ada', language: 'en-US', quality: 'Default' },
  ]),
}));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));

async function start(url: (id: string) => string) {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.settings.set('voiceOffer', 'done');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: url(id) });
  return { id, at: (page: string) => waitFor(() => expect(app.getPathname()).toBe(page)) };
}

async function kept<T>(read: (journal: Journal) => Promise<T>) {
  const journal = await open('later');
  const found = await read(journal);
  await journal.close();
  return found;
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const press = async (name: string | RegExp) => fireEvent.press(await button(name));
/** The box on the page, and once it covers the page also the one in front, which is the last. */
const boxes = (label: string) => screen.getAllByLabelText(label).filter(({ props }) => 'value' in props);
const front = (label: string) => boxes(label).at(-1)!;
async function tapIn(label: string) {
  await screen.findAllByLabelText(label);
  await fireEvent(front(label), 'focus');
  await button('Back to the page');
}
const isGone = () =>
  waitFor(() => expect(screen.queryByRole('button', { name: 'Back to the page' })).toBeNull());

it('covers the page while writing, with one bar, and goes back with every word', async () => {
  const { id } = await start((game) => `/game/${game}?tab=notes`);
  await tapIn('Notes');
  const names = screen.getAllByRole('button').map(({ props }) => props.accessibilityLabel);
  expect(names.slice(names.indexOf('Back to the page'), names.indexOf('Close the keyboard') + 1)).toEqual([
    'Back to the page',
    'Open in Notepad',
    'Listen to what you wrote',
    'Undo',
    'Heading',
    'Bold',
    'Box to tick',
    'List',
    'Link to something in this game',
    'Close the keyboard',
  ]);
  await fireEvent.changeText(front('Notes'), 'Bring the lamp');
  await press('Bold');
  expect(front('Notes').props.value).toContain('**');
  await press('Undo');
  // The arrow in the bar is only for the keys, so the box stays.
  await fireEvent(front('Notes'), 'blur');
  expect(await button('Close the keyboard')).toBeDisabled();
  expect(await button('Back to the page')).toBeTruthy();
  await press('Back to the page');
  await isGone();
  expect(boxes('Notes')).toHaveLength(1);
  expect(front('Notes').props.value).toBe('Bring the lamp');
  expect(await kept((journal) => journal.games.findNotes(id))).toBe('Bring the lamp');
  await tapIn('Notes');
  await fireEvent.press(screen.getByTestId('behind', { includeHiddenElements: true }));
  await isGone();
});

it('goes on in Notepad mode with a note that was never saved, and comes back to the same place', async () => {
  const { id, at } = await start((game) => `/game/${game}/write?kind=note`);
  await tapIn('Note text');
  await fireEvent.changeText(front('Note text'), 'The gate opens');
  await fireEvent(front('Note text'), 'selectionChange', {
    nativeEvent: { selection: { start: 8, end: 8 } },
  });
  await press('Open in Notepad');
  await at('/notepad');
  const page = async () => (await screen.findAllByLabelText('Note')).at(-1)!;
  expect((await page()).props).toMatchObject({ value: 'The gate opens', selection: { start: 8, end: 8 } });
  expect(screen.getByText('Save it in the app')).toBeTruthy();
  await fireEvent.changeText(await page(), 'The gate opens at dusk');
  await press('App mode');
  await at(`/game/${id}/write`);
  await button('Back to the page');
  expect(front('Note text').props.value).toBe('The gate opens at dusk');
  expect(await kept((journal) => journal.entries.list(id))).toEqual([]);
  await press('Kind, General');
  await fireEvent.press(screen.getAllByRole('radio', { name: 'Mystery' }).at(-1)!);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Save' })[0]!);
  await at(`/game/${id}`);
  expect(await kept((journal) => journal.entries.list(id))).toMatchObject([
    { text: 'The gate opens at dusk', discoveryType: 'mystery' },
  ]);
});

it('keeps the game, the kind and Save above the words in Quick add', async () => {
  const { id } = await start(() => '/inbox');
  await tapIn('Note');
  await fireEvent.changeText(front('Note'), 'Ring the bell');
  await press('Game, No game yet');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'Tidewatch' })).at(-1)!);
  await press('Kind, General');
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'To-do' })).at(-1)!);
  expect(await button('Kind, To-do')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Save' })[0]!);
  await isGone();
  expect(await button(/^Open: Saved to Tidewatch/)).toBeTruthy();
  expect(await kept((journal) => journal.entries.list(id))).toMatchObject([
    { kind: 'todo', text: 'Ring the bell' },
  ]);
  expect(front('Note').props.value).toBe('');
});

it('reads what is written, or only the picked words, until something is typed', async () => {
  const { speak } = jest.requireMock<{ speak: jest.Mock }>('expo-speech');
  speak.mockClear();
  await start((game) => `/game/${game}?tab=notes`);
  await tapIn('Notes');
  await fireEvent.changeText(front('Notes'), 'Ring the bell. Wait for dusk.');
  await press('Listen to what you wrote');
  await waitFor(() => expect(speak.mock.calls[0]?.[0]).toBe('Ring the bell.'));
  expect(await button('Back 5 seconds')).toBeTruthy();
  await press('Stop');
  await fireEvent(front('Notes'), 'selectionChange', { nativeEvent: { selection: { start: 15, end: 28 } } });
  await press('Listen to what you wrote');
  await waitFor(() => expect(speak.mock.calls.at(-1)?.[0]).toMatch(/^Wait for dusk/));
  await act(async () => fireEvent.changeText(front('Notes'), 'Ring the bell.'));
  expect(await button('Listen to what you wrote')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
});

it('keeps a long touch from the box behind it, which would open its menu', async () => {
  await start((game) => `/game/${game}?tab=notes`);
  await tapIn('Notes');
  await userEvent.longPress(front('Notes').parent!, { duration: 900 });
  expect(screen.queryByRole('button', { name: 'Move boxes' })).toBeNull();
});
