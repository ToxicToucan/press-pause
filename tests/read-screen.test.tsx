import * as Speech from 'expo-speech';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankPerson } from '@/domain/world/person';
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

const speak = jest.mocked(Speech.speak);
const said = () => speak.mock.calls.map(([text]) => text);
const finishSentence = () =>
  act(async () => (speak.mock.calls.at(-1)![1] as { onDone: () => void }).onDone());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));

beforeEach(() => {
  jest.clearAllMocks();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

async function start(fill: (journal: Journal, gameId: string) => Promise<unknown>, url = '') {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await fill(journal, id);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}${url}` });
  return { id, app, at: (page: string) => waitFor(() => expect(app.getPathname()).toBe(page)) };
}

const story = 'STORY\nDeep in the forest stands a tower. Nobody goes there. The king is ill.';

it('opens a tapped note to read, reads it aloud, and goes quiet when it is changed', async () => {
  const { id, app, at } = await start((journal, gameId) =>
    journal.entries.add({ gameId, kind: 'note', text: story }),
  );
  await press(/^STORY/);
  await at(`/game/${id}/read`);
  expect(await screen.findByText('Nobody goes there. ')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();

  await press('Listen');
  await waitFor(() => expect(said()).toEqual(['STORY.']));
  await finishSentence();
  expect(said().at(-1)).toBe('Deep in the forest stands a tower.');
  expect(screen.getByTestId('line-now')).toHaveTextContent(/^Deep in the forest/);
  // A tap on a line goes on from there.
  await fireEvent.press(screen.getByText('The king is ill.'));
  await waitFor(() => expect(said().at(-1)).toBe('The king is ill.'));
  // Five seconds back is past the short lines before it.
  await press('Back 5 seconds');
  await waitFor(() => expect(said().at(-1)).toBe('STORY.'));
  await fireEvent.press(screen.getByText('The king is ill.'));
  await waitFor(() => expect(said().at(-1)).toBe('The king is ill.'));
  // The speeds stay out of the way until they are asked for.
  expect(screen.queryByRole('radio', { name: 'Speed, double' })).toBeNull();
  await press('Change the speed, now normal');
  expect(await screen.findByRole('radio', { name: 'Speed, double' })).toBeTruthy();
  await press('Pause');
  expect(await screen.findByRole('button', { name: 'Go on' })).toBeTruthy();
  // Stop leaves only the small speaker.
  await press('Stop');
  expect(await screen.findByRole('button', { name: 'Listen' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Back 5 seconds' })).toBeNull();

  await press('Edit');
  await at(`/game/${id}/write`);
  const before = speak.mock.calls.length;
  await fireEvent.changeText((await screen.findAllByLabelText('Note text')).at(-1)!, 'The king is well.');
  await press('Save');
  await at(`/game/${id}/read`);
  expect(await screen.findByText('The king is well.')).toBeTruthy();
  expect(speak).toHaveBeenCalledTimes(before);

  // Deleting it in the form leaves its page too.
  await press('Edit');
  await at(`/game/${id}/write`);
  await press('Delete');
  await at(`/game/${id}`);
  await act(async () => app.unmount());
});

it('keeps hidden parts off the page and out of the voice until they are shown', async () => {
  const { app } = await start(async (journal, gameId) => {
    const { id } = await journal.entries.add({
      gameId,
      kind: 'discovery',
      text: 'The old king',
      details: 'He was the ferryman',
    });
    await journal.hidden.set(gameId, 'entry', id, { parts: ['text', 'details'], label: 'About the king' });
  });
  await press(/^About the king/);
  await press('Listen');
  await waitFor(() => expect(said()).toEqual(['About the king.']));
  await finishSentence();
  expect(said()).toHaveLength(1);
  expect(screen.queryByText(/ferryman|old king/)).toBeNull();

  await press('Show once');
  expect(await screen.findByText('He was the ferryman')).toBeTruthy();
  await press('Hide again');
  await waitFor(() => expect(screen.queryByText(/ferryman/)).toBeNull());
  await act(async () => app.unmount());
});

it('ticks a to-do and its steps, and opens what it is linked to', async () => {
  const { id, app, at } = await start(async (journal, gameId) => {
    const personId = await journal.people.add(gameId, {
      ...blankPerson,
      name: 'Mira',
      notes: 'Owes me a lamp',
    });
    const steps = [{ id: null, text: 'Find oil', optional: false }];
    await journal.entries.add({ gameId, kind: 'todo', text: 'Light the lamp', steps, personIds: [personId] });
  });
  await press(/^Light the lamp/);
  await at(`/game/${id}/read`);
  await fireEvent.press((await screen.findAllByRole('checkbox', { name: 'Finished: Find oil' })).at(-1)!);
  expect(await screen.findByText('Finished “Find oil”')).toBeTruthy();
  await press('Mira, Character');
  await at(`/game/${id}/person/${(await peopleOf(id))[0]}`);
  // Edit is at the top there too, and Listen reads about them.
  expect(screen.getAllByRole('button', { name: 'Edit' }).length).toBeGreaterThan(0);
  await press('Listen');
  await waitFor(() => expect(said().at(-1)).toBe('Mira.'));
  await finishSentence();
  expect(said().at(-1)).toBe('Owes me a lamp.');
  await act(async () => app.unmount());
});

async function peopleOf(gameId: string) {
  const journal = await open('later');
  const people = await journal.people.list(gameId);
  await journal.close();
  return people.map(({ id }) => id);
}

it('reads Game notes and a session, and leaves when the session is deleted', async () => {
  const { id, app, at } = await start(async (journal, gameId) => {
    await journal.games.setNotes(gameId, 'Safe code is on the poster');
    await journal.sessions.add({
      ...{ id: 'one', gameId, place: 'Mill', doing: null, nextStep: null, accomplished: null },
      ...{ notes: 'Met Oren', playedAt: '2026-01-02T10:00:00.000Z', minutes: 30, ends: false },
    });
  }, '?tab=notes');
  await press('Listen to the game notes');
  await waitFor(() => expect(said()).toEqual(['Safe code is on the poster.']));
  await press('Edit');
  await at(`/game/${id}`);
  await act(async () => app.unmount());

  const again = await renderRouter('./src/app', { initialUrl: `/game/${id}/recap` });
  await press(/^Met Oren/);
  await waitFor(() => expect(again.getPathname()).toBe(`/game/${id}/read`));
  expect(await screen.findByText('What you did')).toBeTruthy();
  await press('Delete');
  await waitFor(() => expect(again.getPathname()).toBe(`/game/${id}/recap`));
  await act(async () => again.unmount());
});

it('changes a note without a game', async () => {
  const journal = await open();
  await journal.inbox.add('Bell by the peir');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/inbox' });
  await press(/^Bell by the peir/);
  await press('Edit');
  await fireEvent.changeText(await screen.findByDisplayValue('Bell by the peir'), 'Bell by the pier');
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe('/unfiled'));
  expect(await screen.findByText('Bell by the pier')).toBeTruthy();
  await press('Delete');
  await waitFor(() => expect(app.getPathname()).toBe('/inbox'));
  await press('Undo');
  expect(await screen.findByRole('button', { name: /^Bell by the pier/ })).toBeTruthy();
  await act(async () => app.unmount());
});
