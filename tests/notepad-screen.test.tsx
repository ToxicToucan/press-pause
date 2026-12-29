import { setTimeout as wait } from 'node:timers/promises';

import * as Speech from 'expo-speech';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankPerson } from '@/domain/world/person';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

jest.mock('@/state/dictation', () => ({ canDictate: true, dictate: jest.fn() }));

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
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const box = () => screen.findByPlaceholderText('Write anything.');

async function start(
  fill: (journal: Journal, gameId: string) => Promise<unknown>,
  url: (id: string) => string,
) {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await fill(journal, id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: url(id) });
  return { id, app, at: (page: string) => waitFor(() => expect(app.getPathname()).toBe(page)) };
}

/** What the journal says once everything that was written is saved. */
async function kept<T>(read: (journal: Journal) => Promise<T>) {
  await act(() => wait(50));
  const journal = await open('later');
  const found = await read(journal);
  await journal.close();
  return found;
}

it('flips a game to its folder and back, and writes a note there', async () => {
  const { id, at } = await start(
    async () => undefined,
    (game) => `/game/${game}`,
  );
  await press('Notepad mode');
  await at('/notepad');
  // The folder of this game is open, and shut folders say how much is in them.
  expect(await screen.findByRole('button', { name: /^Tidewatch/, expanded: true })).toBeTruthy();
  await press(/^Notes/);
  await press('Add Note, in Notes');
  // The way back to the app and the arrow for the keys are at the two ends, where they stay while the rest slides.
  const bar = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
  expect(bar.slice(bar.indexOf('App mode'), bar.indexOf('Close the keyboard') + 1)).toEqual([
    'App mode',
    'Talk instead of typing',
    'Listen to what you wrote',
    'Undo',
    'Heading',
    'Bold',
    'Box to tick',
    'List',
    'Link to something in this game',
    'Close the keyboard',
  ]);
  await fireEvent.changeText(await box(), '# The bell');
  await fireEvent.changeText(await box(), '# The bell\nRings **twice**');
  await fireEvent(await box(), 'blur');
  // Formatted once the keys are away, without the signs.
  expect((await screen.findAllByText(/^The bell/)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/\*\*|#/)).toBeNull();
  expect((await kept((journal) => journal.entries.list(id))).map(({ text }) => text)).toEqual([
    '# The bell\nRings **twice**',
  ]);
  await press('App mode');
  await at(`/game/${id}`);
});

it('follows a link to a character and starts the note a broken link asks for', async () => {
  let entry = '';
  await start(
    async (journal, gameId) => {
      await journal.people.add(gameId, { ...blankPerson, name: 'Mara', notes: 'Keeps the lamp' });
      entry = (await journal.entries.add({ gameId, kind: 'note', text: 'Ask [[Mara]] about the [[Gong]]' }))
        .id;
      await journal.settings.set('notepadPage', `${gameId} entry/${entry}`);
    },
    () => '/notepad',
  );
  await fireEvent.press(await screen.findByText('Mara'));
  expect(await screen.findByText('Keeps the lamp')).toBeTruthy();
  // The page the link was on is listed, and one step back.
  expect(await screen.findByText('Linked from')).toBeTruthy();
  await press('The page before');
  await fireEvent.press(await screen.findByText('Gong'));
  expect((await box()).props.value).toBe('Gong');
});

it('ticks a box where it stands, and an emptied note comes back whole with Undo', async () => {
  const text = '- [ ] Lamp\n- [ ] Oil';
  let entry = '';
  await start(
    async (journal, gameId) => {
      entry = (await journal.entries.add({ gameId, kind: 'note', text })).id;
      await journal.settings.set('notepadPage', `${gameId} entry/${entry}`);
    },
    () => '/notepad',
  );
  const now = () => kept(async (journal) => (await journal.entries.find(entry))?.text);
  await fireEvent.press((await screen.findAllByRole('checkbox')).at(-1)!);
  expect(await now()).toBe('- [ ] Lamp\n- [x] Oil');
  await press('Write more');
  await fireEvent.changeText(await box(), '- [');
  await fireEvent.changeText(await box(), '');
  await fireEvent(await box(), 'blur');
  await screen.findByText(/^Deleted/);
  await press(/^Undo/);
  expect(await now()).toBe('- [ ] Lamp\n- [x] Oil');
});

it('keeps an emptied note when the app is left, and lets the player write on', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  listen.mockClear();
  const turn = (state: AppStateStatus) =>
    act(async () =>
      listen.mock.calls.forEach(([, listener]) => (listener as (to: AppStateStatus) => void)(state)),
    );
  let entry = '';
  await start(
    async (journal, gameId) => {
      entry = (await journal.entries.add({ gameId, kind: 'note', text: 'The lamp is out' })).id;
      await journal.settings.set('notepadPage', `${gameId} entry/${entry}`);
    },
    () => '/notepad',
  );
  const now = () => kept(async (journal) => (await journal.entries.find(entry))?.text);
  await press('Write more');
  await fireEvent.changeText(await box(), 'T');
  await fireEvent.changeText(await box(), '');
  await turn('background');
  expect(await now()).toBe('The lamp is out');
  expect(screen.queryByText(/^Deleted/)).toBeNull();
  await turn('active');
  await fireEvent.changeText(await box(), 'The lamp is lit');
  await fireEvent(await box(), 'blur');
  expect(await now()).toBe('The lamp is lit');
});

it('keeps hidden words out of the folders and the page until they are shown once', async () => {
  let entry = '';
  await start(
    async (journal, gameId) => {
      entry = (await journal.entries.add({ gameId, kind: 'note', text: 'Mara did it' })).id;
      await journal.hidden.set(gameId, 'entry', entry, { parts: ['text'], label: null });
      await journal.settings.set('notepadPage', `${gameId} entry/${entry}`);
    },
    () => '/notepad',
  );
  await screen.findByRole('button', { name: 'App mode' });
  await act(async () => undefined);
  expect(screen.queryByText(/Mara did it/)).toBeNull();
  expect(screen.queryByRole('button', { name: /^Write/ })).toBeNull();
  await press('Show once');
  expect(await screen.findByText('Mara did it')).toBeTruthy();
});

it('goes back to Home, or to the game whose page was opened from there', async () => {
  const { id, at } = await start(
    async () => undefined,
    () => '/',
  );
  await press('View');
  await press('Notepad mode');
  await at('/notepad');
  await press('App mode');
  await at('/');
  await press('View');
  await press('Notepad mode');
  await at('/notepad');
  // Folders stay open or shut from the last time.
  for (const folder of [/^Tidewatch/, /^Notes, 1/]) {
    const [row] = await screen.findAllByRole('button', { name: folder });
    if (!row.props.accessibilityState?.expanded) await fireEvent.press(row);
  }
  await press('Game notes');
  await press('App mode');
  await at(`/game/${id}`);
});

it('reads a page aloud, with pause, back and forward while it does', async () => {
  const text =
    '# Plan\nOil the **lamp** before the long night, and leave the mill open for those who come after.';
  await start(
    async (journal, gameId) => {
      const { id } = await journal.entries.add({ gameId, kind: 'note', text });
      await journal.settings.set('notepadPage', `${gameId} entry/${id}`);
    },
    () => '/notepad',
  );
  const last = () => jest.mocked(Speech.speak).mock.calls.at(-1)?.[0];
  await waitFor(() => expect(screen.getByRole('button', { name: 'Listen to this page' })).toBeEnabled());
  expect(screen.queryByRole('button', { name: 'Forward 5 seconds' })).toBeNull();
  await press('Listen to this page');
  await waitFor(() => expect(last()).toBe('Plan.'));
  await press('Forward 5 seconds');
  await waitFor(() => expect(last()).toBe('who come after.'));
  await press('Back 5 seconds');
  await waitFor(() => expect(last()).toBe('Plan.'));
  // A tap on a line goes there while it reads, and types there otherwise.
  await fireEvent.press(screen.getByText(/^Oil the/));
  await waitFor(() => expect(last()).toMatch(/^Oil the lamp before/));
  await press('Pause');
  expect(await screen.findByRole('button', { name: 'Go on' })).toBeTruthy();
  await press('Stop reading');
  expect(await screen.findByRole('button', { name: 'Listen to this page' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Forward 5 seconds' })).toBeNull();
  await fireEvent.press(screen.getByText(/^Oil the/));
  expect(await box()).toBeTruthy();
});
