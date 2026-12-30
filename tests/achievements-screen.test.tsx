import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankAchievement } from '@/domain/journal/achievement';
import { noCounter } from '@/domain/journal/counter';
import { today } from '@/domain/basics/dates';
import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  return { journal, gameId };
}

it('has no tab until the first one is written, then earns it, undoes that and earns it again', async () => {
  const { journal, gameId } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  await press(/^Open Progress and rating/);
  await press('+ Achievement');
  const name = await screen.findByLabelText('What do you want to pull off?');
  expect(screen.queryByRole('tab', { name: /^Achievements/ })).toBeNull();
  await fireEvent.changeText(name, 'No healing');
  await fireEvent.press(screen.getByRole('radio', { name: '👑' }));
  await press('Save');

  // It opens on the tab that came with it.
  await press('Earn No healing');
  expect(await screen.findByRole('tab', { name: 'Achievements, 1' })).toBeTruthy();
  expect(await screen.findByText('You earned all of them.')).toBeTruthy();
  await press('Undo');
  await press('Earn No healing');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Earn No healing' })).toBeNull());
  app.unmount();

  const after = await open('later');
  expect(await after.achievements.list(gameId)).toMatchObject([
    { title: 'No healing', icon: '👑', earnedOn: today() },
  ]);
  await after.close();
});

it('links a counter, shows when it is done, and lets the player change the day', async () => {
  const { journal, gameId } = await start();
  await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Shells',
    counter: { ...noCounter, count: 10, target: 10 },
  });
  const id = await journal.achievements.add(gameId, { ...blankAchievement, title: 'Collector' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=achievement` });
  await press(/^Collector/);
  await press('Edit');
  await press('+ To-do or counter');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Shells' }));
  await press('Save');
  // It is on the page to read as well, and a tap opens the counter.
  expect(await screen.findByRole('button', { name: /^Shells, .*10 of 10/ })).toBeTruthy();
  await press('Back');
  expect(await screen.findByText('Ready to earn. Done: Shells: 10 of 10')).toBeTruthy();

  await press(/^Collector/);
  await press('Edit');
  const day = await screen.findByLabelText('Earned on');
  await fireEvent.changeText(day, 'soon');
  await press('Save');
  expect(await screen.findByText(/^Write a day such as/)).toBeTruthy();
  await fireEvent.changeText(day, '24 December 2026');
  expect(await screen.findByText(/24.*2026/)).toBeTruthy();
  await press('Save');
  expect(await screen.findByText(/^Earned .*2026/)).toBeTruthy();
  app.unmount();

  const after = await open('later');
  expect(await after.achievements.list(gameId)).toMatchObject([{ id, earnedOn: '2026-12-24' }]);
  await after.close();
});

it('keeps the tab and the button away once the tab is turned off', async () => {
  const { journal, gameId } = await start();
  await journal.achievements.add(gameId, { ...blankAchievement, title: 'Collector' });
  await journal.games.setTabs(gameId, '-achievement');
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  await press(/^Open Progress and rating/);
  expect(await screen.findByRole('button', { name: 'Change progress and review' })).toBeTruthy();
  expect(screen.queryByRole('tab', { name: /^Achievements/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Achievement/ })).toBeNull();
});

it('asks before it opens a hidden one', async () => {
  const { journal, gameId } = await start();
  const id = await journal.achievements.add(gameId, { ...blankAchievement, title: 'Collector' });
  await journal.hidden.set(gameId, 'achievement', id, { parts: ['title'], label: null });
  await journal.close();
  await renderRouter('./src/app', {
    initialUrl: `/game/${gameId}/achievement-form?achievement=${id}`,
  });
  await press('Show once');
  expect(await screen.findByDisplayValue('Collector')).toBeTruthy();
});

it('opens straight on one, before the list of them was read', async () => {
  const { journal, gameId } = await start();
  const id = await journal.achievements.add(gameId, { ...blankAchievement, title: 'No healing' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${gameId}/read?achievement=${id}` });
  expect(await screen.findByText('No healing')).toBeTruthy();
  expect(screen.queryByText('Something went wrong')).toBeNull();
});
