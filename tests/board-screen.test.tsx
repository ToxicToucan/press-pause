import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankConnection } from '@/domain/world/connection';
import { blankPerson } from '@/domain/world/person';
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
const choose = async (name: string) =>
  fireEvent.press((await screen.findAllByRole('radio', { name })).at(-1)!);
const touch = (pageX: number, pageY: number) => ({ nativeEvent: { touches: [{ pageX, pageY }] } });

async function layOut() {
  const board = await screen.findByTestId('board');
  await fireEvent(board, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 600 } } });
  return board;
}

/** Puts a finger down, moves it and lets go, the way a phone reports it. */
async function drag(from: [number, number], to: [number, number]) {
  const board = await screen.findByTestId('board');
  await fireEvent(board, 'startShouldSetResponderCapture', touch(...from));
  await fireEvent(board, 'responderGrant', touch(...from));
  await fireEvent(board, 'responderMove', touch(...to));
  await fireEvent(board, 'responderRelease', touch(...to));
}

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const mira = await journal.people.add(gameId, { ...blankPerson, name: 'Mira' });
  const oren = await journal.people.add(gameId, { ...blankPerson, name: 'Oren' });
  return { journal, gameId, mira, oren };
}

it('puts everyone on the board, draws a string, moves a card and undoes it', async () => {
  const { journal, gameId, mira, oren } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=person` });
  await press('Connect them on a board');
  expect(app.getPathname()).toBe(`/game/${gameId}/board`);
  await layOut();
  await press('Put everyone on the board');
  expect(await screen.findByRole('button', { name: 'Mira' })).toBeTruthy();

  const now = await open();
  const { cards } = await now.connections.board(gameId);
  await now.close();
  const [a, b] = [mira, oren].map((id) => cards.find(({ personId }) => personId === id)!);
  // Everything is in view, so the middle of the screen is the middle of both.
  const [left, top] = [200 - (a.x + b.x) / 2, 300 - (a.y + b.y) / 2];
  await drag([left + a.x, top + a.y + 61], [left + b.x, top + b.y]);
  expect(await screen.findByText('Mira and Oren')).toBeTruthy();
  expect(app.getPathname()).toBe(`/game/${gameId}/connection`);
  await choose('Enemy');
  await choose('I suspect it');
  await press('Save');
  expect(await screen.findByRole('button', { name: 'Mira and Oren: Enemy, suspected' })).toBeTruthy();
  expect(screen.getByText('Enemy?')).toBeTruthy();

  await layOut();
  await drag([left + a.x, top + a.y], [left + a.x + 30, top + a.y + 50]);
  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: 'Undo' })[0].props.accessibilityState.disabled).toBe(false),
  );
  const moved = await open();
  const spotOfMira = async () => {
    // Undo and Redo save before the button lets go.
    await act(async () => undefined);
    return (await moved.connections.board(gameId)).cards.find(({ personId }) => personId === mira);
  };
  expect(await spotOfMira()).toEqual({ personId: mira, x: a.x + 30, y: a.y + 50 });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Undo' })[0]);
  expect(await spotOfMira()).toEqual(a);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Redo' })[0]);
  expect(await spotOfMira()).toEqual({ personId: mira, x: a.x + 30, y: a.y + 50 });
  await app.unmount();
  await moved.close();
});

it('does all of it without dragging: connects, moves, turns around, takes off and deletes', async () => {
  const { journal, gameId, mira, oren } = await start();
  await journal.connections.addCards(gameId, [mira, oren], { x: 0, y: 0 });
  const before = (await journal.connections.board(gameId)).cards.find(({ personId }) => personId === mira)!;
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/board` });
  await layOut();
  await press('Mira');
  await press('Move');
  await press('Move right');
  await press('Done');
  await press('Connect Oren');
  await press('Mira');
  await choose('Belongs to');
  expect(await screen.findByText('Oren → Mira')).toBeTruthy();
  await press('Add an arrow, proof and more');
  await choose('Mira → Oren');
  await press('Save');
  await press('Mira to Oren: Belongs to');
  await press('Edit the connection');
  await fireEvent.changeText(await screen.findByLabelText('In your own words'), 'Sworn to him');
  await press('Save');
  await press('Mira to Oren: Sworn to him');

  const after = await open();
  const [string] = await after.connections.list(gameId);
  expect(string).toMatchObject({ fromId: mira, toId: oren, points: true, label: 'Sworn to him' });
  const now = (await after.connections.board(gameId)).cards.find(({ personId }) => personId === mira)!;
  expect(now.x).toBe(before.x + 40);

  await press('Delete the connection');
  await waitFor(() => expect(screen.queryByText('Sworn to him')).toBeNull());
  expect(await after.connections.list(gameId)).toEqual([]);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Undo' })[0]);
  expect(await screen.findByText('Sworn to him')).toBeTruthy();
  await app.unmount();
  await after.close();
});

it('has the same in a list and on a character, and says nothing of what is hidden', async () => {
  const { journal, gameId, mira, oren } = await start();
  const guild = await journal.people.add(gameId, { ...blankPerson, name: 'Guild', kind: 'group' });
  const { id } = await journal.connections.add(gameId, {
    ...blankConnection,
    fromId: mira,
    toId: oren,
    label: 'Secret twins',
  });
  await journal.connections.add(gameId, { ...blankConnection, fromId: guild, toId: oren, kind: 'enemy' });
  await journal.hidden.set(gameId, 'connection', id, { parts: ['all'], label: null });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/person/${oren}` });
  expect(await screen.findByRole('button', { name: 'Guild and Oren, Enemy' })).toBeTruthy();
  expect(screen.queryByText(/twins|Mira|Hidden connection/)).toBeNull();
  await app.unmount();

  const board = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/board` });
  await layOut();
  expect(await screen.findByRole('button', { name: 'Mira' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Oren. 1 connection' })).toBeTruthy();
  expect(screen.queryByText(/twins/)).toBeNull();
  await board.unmount();

  const list = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/connections` });
  await press('Hidden connection');
  expect(await screen.findByRole('button', { name: 'Show once' })).toBeTruthy();
  expect(screen.queryByText(/twins/)).toBeNull();
  await press('Show once');
  expect(await screen.findByText('Secret twins')).toBeTruthy();
  await list.unmount();
});
