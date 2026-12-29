import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry, type EntryDetails } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const pick = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);

/** A game with a session behind it and two to-dos. */
async function start() {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const add = (kind: 'todo' | 'discovery', text: string, more: Partial<EntryDetails> = {}) =>
    journal.entries.add({ ...blankEntry, ...more, kind, text, gameId: id });
  await add('todo', 'Ask Oren');
  await add('todo', 'Find spiders');
  await journal.sessions.add({
    id: 's',
    gameId: id,
    place: null,
    doing: null,
    nextStep: 'Look around the mill',
    accomplished: null,
    notes: 'Got into the castle',
    playedAt: '2026-01-01T12:00:00.000Z',
    minutes: 45,
  });
  return { journal, id, add };
}

it('updates what was done and where to go without a session, and undoes it', async () => {
  const { journal, id } = await start();
  await journal.settings.set('recapOpen', 'yes');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await screen.findByText('What you did')).toBeTruthy();
  expect(await screen.findByText('Where you were going')).toBeTruthy();

  await press('Update');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/going`));
  expect((await screen.findByLabelText('Type it')).props.value).toBe('Look around the mill');
  // Picking empties what was typed.
  await pick('Ask Oren');
  expect((await screen.findByLabelText('Type it')).props.value).toBe('');
  await press('Save');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Ask Oren' }));
  expect(await screen.findByText('Where to next?')).toBeTruthy();
  expect(await screen.findByText('Done since then')).toBeTruthy();
  await pick('Find spiders');
  expect(await screen.findByRole('checkbox', { name: 'Find spiders' })).toBeTruthy();

  await press('Update');
  await type('Anything since then?', 'Oren lied');
  await press('Save');
  expect(await screen.findByText('Oren lied')).toBeTruthy();
  // The older one is history, and where to go stayed.
  expect(await screen.findByText('Got into the castle')).toBeTruthy();
  expect(await screen.findByRole('checkbox', { name: 'Find spiders' })).toBeTruthy();
  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Oren lied')).toBeNull());
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.sessions.list(id)).toHaveLength(1);
  expect(await after.drafts.get(`going/${id}`)).toBeNull();
  await after.close();
});

it('keeps half an update when the app closes, and saves both halves in one entry', async () => {
  const { journal, id } = await start();
  await journal.close();
  const first = await renderRouter('./src/app', { initialUrl: `/game/${id}/going` });
  await type('Anything since then?', 'Found a rope');
  await type('Type it', 'Up the tower');
  await act(async () => first.unmount());
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/going` });
  expect((await screen.findByLabelText('Type it')).props.value).toBe('Up the tower');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());
  const after = await open();
  const [newest] = await after.sessions.list(id);
  expect(newest).toMatchObject({ notes: 'Found a rope', nextStep: 'Up the tower', minutes: null });
  await after.close();
});

it('asks both questions when a session ends, and offers that to-do first the next time', async () => {
  const { journal, id } = await start();
  await journal.playTime.start(id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/stop?ended=paused` });
  await press('Session notes');
  expect(await screen.findByText('What did you do?')).toBeTruthy();
  expect(await screen.findByText('Where are you going next?')).toBeTruthy();
  expect(await screen.findByText('Now: Look around the mill. Leave this empty to keep it.')).toBeTruthy();
  await type('In this session', 'Beat the crab');
  await pick('Find spiders');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());

  const next = await renderRouter('./src/app', { initialUrl: `/game/${id}/start` });
  expect(await screen.findByRole('checkbox', { name: 'Find spiders, Where you were going' })).toBeTruthy();
  await act(async () => next.unmount());
  const after = await open();
  const [newest] = await after.sessions.list(id);
  expect(newest).toMatchObject({ notes: 'Beat the crab', nextStep: null });
  expect((await after.entries.find(newest.nextTodoId!))?.text).toBe('Find spiders');
  await after.close();
});

it('says where a new item may help, and sorts what to come back to', async () => {
  const { journal, id, add } = await start();
  await add('discovery', 'Small chest', {
    discoveryType: 'mystery',
    needs: 'A little key',
    needsReturn: true,
  });
  await add('discovery', 'High ledge', { discoveryType: 'mystery', needs: 'A rope', needsReturn: true });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/write?kind=discovery&find=item` });
  await type('Note text', 'Mill key');
  await press('Save');
  expect(await screen.findByText('Saved. “Mill key” may help in 1 spot you wrote down')).toBeTruthy();
  await press('Show');
  expect(await screen.findByText('Try it here')).toBeTruthy();
  await press('Not here: Small chest');
  await waitFor(() => expect(screen.queryByText('Try it here')).toBeNull());
  await press('Undo');
  expect(await screen.findByText('Try it here')).toBeTruthy();
  await press('Everything to come back to');
  expect(await screen.findByText('You may have what it needs')).toBeTruthy();
  expect(await screen.findByText('Still looking')).toBeTruthy();
  await act(async () => app.unmount());
});
