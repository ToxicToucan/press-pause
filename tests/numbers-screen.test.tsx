import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

type FakeableAPI =
  NonNullable<Parameters<typeof jest.useFakeTimers>[0]> extends { doNotFake?: (infer T)[] } ? T : never;

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

it('says what to do in an empty journal', async () => {
  await (await open()).close();
  const app = await renderRouter('./src/app', { initialUrl: '/pick' });
  expect(await screen.findByText(/^Nothing to pick from yet/)).toBeTruthy();
  await app.unmount();
});

it('picks the only game on hold, says why, and lines it up', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'onHold' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/pick?source=onHold' });
  await press('Pick for me');
  expect(await screen.findByText('Lantern Hollow')).toBeTruthy();
  expect(screen.getByText('On hold.')).toBeTruthy();
  await press('Add to Up next');
  expect(await screen.findByText("It's in Up next.")).toBeTruthy();
  await app.unmount();
});

const addAt = async (journal: Journal, title: string, playedAt: string | null, minutes: number | null) => {
  const { id: gameId } = await journal.games.add({ title });
  if (!playedAt) return gameId;
  await journal.sessions.add({
    id: title,
    gameId,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: 'Played',
    playedAt,
    minutes,
  });
  return gameId;
};

it('shows a year by month and as a list, with the time played', async () => {
  const journal = await open();
  const id = await addAt(journal, 'Lantern Hollow', '2025-02-10T12:00:00.000Z', 95);
  await addAt(journal, 'Tidewatch', '2025-03-10T12:00:00.000Z', null);
  await journal.games.setStatus(id, { finishedOn: '2025-02-10', rating: { score: 80, as: 'stars' } });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/numbers?year=2025' });
  expect(await screen.findByLabelText('February, 1 game')).toBeTruthy();
  expect(screen.getByLabelText('March, 1 game')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Lantern Hollow, beaten, 4 stars, 1 h 35 min' })).toBeTruthy();
  expect(screen.getByText('1h 35m')).toBeTruthy();
  expect(screen.getByText('1 h 35 min played')).toBeTruthy();
  // No time was written down for this one, so nothing is said about it.
  expect(screen.getByRole('button', { name: 'Tidewatch' })).toBeTruthy();
  expect(screen.queryByText(/^0/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Lantern Hollow, 1 h 35 min' })).toBeTruthy();
  expect(screen.getByText("One session has no time written down, so it isn't counted.")).toBeTruthy();
  await press('Show one list');
  expect(
    await screen.findByRole('button', { name: 'Lantern Hollow, Beaten in February, 4 stars, 1 h 35 min' }),
  ).toBeTruthy();
  expect(screen.queryByLabelText('February, 1 game')).toBeNull();
  await press('Look back on 2025');
  expect(
    await screen.findByLabelText('2025 in games. 2 games. 1 beaten. 1.5 h played. Tidewatch. Lantern Hollow'),
  ).toBeTruthy();
  expect(screen.getAllByText('1 h 35 min').length).toBeGreaterThan(1);
  await app.unmount();
});

it('corrects the months of a game, takes it back, and adds one from long ago', async () => {
  const journal = await open();
  await addAt(journal, 'Lantern Hollow', '2024-02-10T12:00:00.000Z', null);
  await journal.settings.set('yearView', 'list');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/numbers?year=2024' });
  await press('More actions for Lantern Hollow');
  await press('Months played');
  const month = async (name: string) =>
    fireEvent.press(await screen.findByRole('checkbox', { name: `${name} 2024` }));
  expect(await screen.findByRole('checkbox', { name: 'February 2024', checked: true })).toBeTruthy();
  await month('February');
  await month('April');
  await month('May');
  await press('Save');
  expect(await screen.findByRole('button', { name: /^Lantern Hollow, Apr to May/ })).toBeTruthy();
  await press('Undo');
  expect(await screen.findByRole('button', { name: /^Lantern Hollow, February/ })).toBeTruthy();

  await press('Add a game you played in 2024');
  await fireEvent.changeText(await screen.findByLabelText('Game'), 'Glass Orchard');
  await press('Add Glass Orchard');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'In 2024, not sure when' }));
  await press('Save');
  expect(await screen.findByRole('button', { name: 'Glass Orchard, Some time in 2024' })).toBeTruthy();
  await app.unmount();
});

it('looks back on Home as the year turns, until it is put away', async () => {
  // Only the date is made up, or the pages would wait for clocks that never move.
  jest.useFakeTimers({
    now: new Date('2026-01-10T12:00:00'),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
    ]
      .concat(['nextTick', 'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame'])
      .concat(['cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback']) as FakeableAPI[],
  });
  const journal = await open();
  const year = 2025;
  const id = await addAt(journal, 'Lantern Hollow', `${year}-02-10T12:00:00.000Z`, null);
  await journal.games.setStatus(id, { finishedOn: `${year}-02-10`, playState: 'beaten' });
  const { id: playing } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(playing, { playState: 'playing' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('You played 1 game and beat it.')).toBeTruthy();
  // It never stands above the current game.
  const inOrder = screen
    .getAllByText(/^(Current game|Your 2025 in games|Beaten)$/)
    .map((each) => String(each.props.children));
  expect(inOrder.indexOf('Your 2025 in games')).toBeGreaterThan(inOrder.indexOf('Current game'));
  expect(inOrder.indexOf('Your 2025 in games')).toBeLessThan(inOrder.lastIndexOf('Beaten'));
  await press(`Put your ${year} away`);
  await waitFor(() => expect(screen.queryByText('You played 1 game and beat it.')).toBeNull());
  await press('Undo');
  await press('Look back');
  expect(await screen.findByText('Lantern Hollow, in February')).toBeTruthy();
  await app.unmount();
  jest.useRealTimers();
});

it('leads from Home to What should I play? only when there is something to pick', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Current game')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'What should I play?' })).toBeNull();
  await app.unmount();

  const later = await open('later');
  await later.games.add({ title: 'Glass Orchard' });
  await later.playTime.start(id);
  await later.close();
  const again = await renderRouter('./src/app', { initialUrl: '/' });
  // On the stand and on its shelf.
  await waitFor(() => expect(screen.getAllByText('Playing')).toHaveLength(2));
  await fireEvent.press(await screen.findByRole('button', { name: 'What should I play?' }));
  expect(again.getPathname()).toBe('/pick');
});
