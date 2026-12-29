import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { linesOf } from '@/domain/journal/controls';
import { describeBreak, describeDay } from '@/domain/basics/dates';
import { blankPerson } from '@/domain/world/person';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const blank = { place: null, doing: null, nextStep: null, accomplished: null, notes: null, minutes: null };

it('puts long breaks into words people use', () => {
  const now = new Date(2026, 11, 24, 12);
  const at = (days: number) => new Date(2026, 11, 24 - days, 20).toISOString();
  expect([20, 21, 49, 180, 365, 1100].map((days) => describeDay(at(days), now))).toEqual([
    '20 days ago',
    '3 weeks ago',
    '7 weeks ago',
    '6 months ago',
    '12 months ago',
    '3 years ago',
  ]);
  expect(describeBreak(at(20), now)).toBeNull();
  expect(describeBreak(at(21), now)).toBe('3 weeks');
});

it('keeps controls with the game, in backups, copies to read and search', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  expect(await journal.games.findControls(id)).toBe('');
  await journal.games.setControls(id, '  Hold L2 to parry\n\n Circle rolls \n');
  expect(linesOf(await journal.games.findControls(id))).toEqual(['Hold L2 to parry', 'Circle rolls']);

  const copy = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await copy.backup.restore(await journal.backup.create());
  expect(await copy.games.findControls(id)).toBe(await journal.games.findControls(id));
  await copy.close();

  expect(await readableCopy(journal)).toContain('## Controls\n\n- Hold L2 to parry\n- Circle rolls');
  await journal.games.setControls(id, '  ');
  expect(await journal.games.findControls(id)).toBe('');
  await journal.close();
});

it('welcomes the player back after weeks away, and not before', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.sessions.add({ ...blank, id: 's0', gameId: id, place: 'Mill', playedAt: daysAgo(60) });
  await journal.sessions.add({
    ...blank,
    id: 's1',
    gameId: id,
    nextStep: 'Ring the bell',
    playedAt: daysAgo(49),
  });
  for (const name of ['Ada', 'Bo', 'Cy', 'Di', 'Ed']) {
    await journal.people.add(id, { ...blankPerson, name, status: `${name} is lost` });
  }
  await journal.people.add(id, { ...blankPerson, kind: 'group', name: 'Harbor Guild' });
  await journal.games.setControls(id, 'Hold L2 to parry');
  const { id: recent } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.sessions.add({
    ...blank,
    id: 's2',
    gameId: recent,
    nextStep: 'Plant a seed',
    playedAt: daysAgo(3),
  });
  await journal.close();

  await renderRouter('./src/app', { initialUrl: `/game/${id}/start` });
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(screen.getByText(/^It's been 7 weeks\./)).toBeOnTheScreen();
  expect(screen.getByText('Ring the bell')).toBeOnTheScreen();
  expect(screen.getByText('Mill')).toBeOnTheScreen();
  // Four people at first, and no groups.
  expect(screen.queryByText('Harbor Guild')).toBeNull();
  await press('Show all 5');
  expect(await screen.findByText('Ed is lost')).toBeOnTheScreen();
  // Shut until it is tapped.
  expect(screen.queryByText('Hold L2 to parry')).toBeNull();
  await press('Open Controls');
  expect(await screen.findByText('Hold L2 to parry')).toBeOnTheScreen();
  await press('Start session');
  expect(await screen.findByRole('button', { name: /I'm done/ })).toBeOnTheScreen();
  await screen.unmount();

  // Starting one always starts at once. Only after weeks away the message leads there.
  const app = await renderRouter('./src/app', { initialUrl: `/game/${recent}` });
  await press(/Start a session of Glass Orchard/);
  expect(await screen.findByRole('button', { name: /I'm done/ })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Catch up' })).toBeNull();
  await screen.unmount();
  const again = await open();
  await again.playTime.end(id);
  await again.sessions.remove('s2');
  await again.close();
  expect(app).toBeTruthy();
});

it('writes controls from Wiki and guides, then keeps them in a box that starts shut', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await screen.findByRole('button', { name: '+ Controls' });
  expect(screen.queryByText('Controls')).toBeNull();
  await press('+ Controls');
  await fireEvent.changeText(await screen.findByLabelText('What do the buttons do?'), 'Hold L2 to parry');
  await press('Save');
  await screen.findAllByRole('button', { name: 'Controls, 1' });
  expect(screen.queryByRole('button', { name: '+ Controls' })).toBeNull();
  expect(screen.queryByText('Hold L2 to parry')).toBeNull();
  await press('Open Controls');
  expect(await screen.findByText('Hold L2 to parry')).toBeOnTheScreen();
  await screen.findByRole('button', { name: 'Minimize Controls' });
  await screen.unmount();

  // Open is remembered.
  await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  expect(await screen.findByText('Hold L2 to parry')).toBeOnTheScreen();
});

it('opens from Recap at any time, and says when the last session was', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.sessions.add({
    ...blank,
    id: 's1',
    gameId: id,
    nextStep: 'Ring the bell',
    playedAt: daysAgo(1),
  });
  await journal.people.add(id, { ...blankPerson, name: 'Ada' });
  await journal.settings.set('recapOpen', 'yes');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Welcome back');
  expect(await screen.findByText(/^You last played yesterday\./)).toBeOnTheScreen();
  expect(screen.getByText("Who's who")).toBeOnTheScreen();
  await press('Start session');
  expect(await screen.findByRole('button', { name: /I'm done/ })).toBeOnTheScreen();
  expect(app.getPathname()).toBe(`/game/${id}`);
});
