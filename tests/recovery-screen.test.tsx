import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));
const valueOf = async (label: string) => (await screen.findByLabelText(label)).props.value;
const show = (url: string) => renderRouter('./src/app', { initialUrl: url });
const leave = () => act(async () => screen.unmount());

const words = {
  id: 'old',
  place: null,
  doing: null,
  nextStep: null,
  accomplished: null,
  notes: 'Found a door',
  playedAt: '2026-01-01T20:00:00.000Z',
};

/** A session that was saved while its draft stayed behind, and a later one that is still open. */
async function interrupted(draft: object) {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.playTime.start(id);
  await journal.sessions.add({ ...words, gameId: id, minutes: 20, ends: true });
  await journal.playTime.start(id);
  await journal.drafts.set(`stop/${id}`, { ...words, hours: '', minutes: '20', ...draft });
  await journal.close();
  return id;
}

it('starts the next stopping point empty when the last one was saved after all', async () => {
  const id = await interrupted({});
  const app = await show(`/game/${id}/stop?ended=paused`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Session notes' }));
  expect(await valueOf('In this session')).toBe('');
  await fireEvent.changeText(screen.getByLabelText('In this session'), 'Went inside');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await leave();
  const journal = await open('after');
  expect((await journal.sessions.list(id)).map(({ notes }) => notes).sort()).toEqual([
    'Found a door',
    'Went inside',
  ]);
  expect((await journal.playTime.find(id)).sitting).toBeNull();
  expect(await journal.drafts.get(`stop/${id}`)).toBeNull();
  await journal.close();
});

it('keeps words that were never saved, and saves them as a note of their own', async () => {
  const id = await interrupted({ notes: 'The door was a trap' });
  const app = await show(`/game/${id}/stop?ended=paused`);
  expect(await valueOf('In this session')).toBe('The door was a trap');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await leave();
  const journal = await open('after');
  const list = await journal.sessions.list(id);
  expect(list.map(({ notes }) => notes).sort()).toEqual(['Found a door', 'The door was a trap']);
  expect(list.find((session) => session.id === 'old')).toMatchObject({ notes: 'Found a door', minutes: 20 });
  expect((await journal.playTime.find(id)).sitting).toBeNull();
  await journal.close();
});

it('never puts the words of a hidden place or note in a new one', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const mill = await journal.places.add(id, { name: 'Mill', parentId: null, notes: null });
  const note = await journal.entries.add({ gameId: id, kind: 'note', text: 'Bell' });
  // Half a change to each, where builds up to 92 put it.
  await journal.drafts.set(`place/${id}/${mill}`, {
    name: 'Mill',
    parentId: null,
    notes: 'The keeper hides here',
  });
  await journal.drafts.set(`write/${id}/${note.id}`, { text: 'Bell that wakes the keeper' });
  await journal.hidden.set(id, 'place', mill, { parts: ['notes'], label: null });
  await journal.close();

  await show(`/game/${id}/place-form?parent=${mill}`);
  expect(await valueOf('Name')).toBe('');
  expect(screen.getByLabelText('Notes').props.value).toBe('');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Cellar');
  await leave();

  await show(`/game/${id}/write?source=${note.id}`);
  expect(await valueOf('To-do text')).toBe('');
  await leave();

  // The change is still there, behind the question that hidden things ask.
  await show(`/game/${id}/place-form?place=${mill}`);
  await fireEvent.press(await screen.findByRole('button', { name: /^Show/ }));
  expect(await valueOf('Notes')).toBe('The keeper hides here');
  expect(await valueOf('Name')).toBe('Mill');
  await leave();
  await show(`/game/${id}/place-form?parent=${mill}`);
  expect(await valueOf('Name')).toBe('Cellar');
  await leave();
});

it('says on the page when what is typed isn’t being saved', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const driver = openNodeDriver(path());
  let isFull = false;
  mockOpen.mockImplementation(async () => ({
    ...driver,
    run: async (sql: string, params: []) => {
      if (isFull && sql.includes('INTO drafts')) throw new Error('database or disk is full');
      return driver.run(sql, params);
    },
  }));
  await show(`/game/${id}/place-form`);
  const name = await screen.findByLabelText('Name');
  isFull = true;
  await fireEvent.changeText(name, 'Cellar');
  expect(await screen.findByText(/isn’t saving what you type/)).toBeTruthy();
  expect(screen.getByLabelText('Name').props.value).toBe('Cellar');
  isFull = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByText(/isn’t saving what you type/)).toBeNull());
  await leave();
  const after = await open('after');
  expect(await after.drafts.get(`place/${id}`)).toMatchObject({ name: 'Cellar' });
  await after.close();
});
