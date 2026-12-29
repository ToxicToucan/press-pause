import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { today } from '@/domain/basics/dates';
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

it('writes thoughts next to a review, changes the day, deletes them and undoes that', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(id, { review: 'Loved it' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press(/^Open Progress and rating/);
  await press('+ Thoughts');
  await fireEvent.changeText(await screen.findByLabelText('What do you think of it?'), 'The bell scares me');
  await press('Save');
  await press(/^First impressions, .*The bell scares me/);
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Day'), '2026-01-02');
  await fireEvent.press(screen.getByRole('radio', { name: 'Partway through' }));
  await press('Save');
  await press('Back');
  await press(/^Partway through, January 2, 2026/);
  await press('Delete');
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Partway through/ })).toBeNull());
  await press('Undo');
  expect(await screen.findByRole('button', { name: /^Partway through/ })).toBeTruthy();
  expect(screen.getByText('Loved it')).toBeTruthy();
  app.unmount();
  const after = await open('later');
  expect(await after.reviews.list(id)).toMatchObject([{ kind: 'midway', day: '2026-01-02' }]);
  await after.close();
});

it('rates parts of a game with names of the player’s own', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/rating` });
  await press('Rate parts of it');
  await fireEvent.press(await screen.findByRole('checkbox', { name: '+ Music' }));
  await press('Music, 4 stars');
  await press('Music, 4 stars');
  await fireEvent.changeText(screen.getByLabelText('Something else'), 'Bosses');
  await press('Add Bosses');
  await press('Bosses, 2 stars');
  await fireEvent.press(screen.getByRole('checkbox', { name: '+ Story' }));
  await press('Save');
  await press('Open Progress and rating, Parts rated');
  expect(await screen.findByText('3.5 stars')).toBeTruthy();
  app.unmount();
  const after = await open('later');
  // Story was never given any stars.
  expect((await after.games.find(id))?.partRatings).toEqual([
    { name: 'Music', score: 70, as: 'stars' },
    { name: 'Bosses', score: 40, as: 'stars' },
  ]);
  await after.close();
});

it('leaves a game and the time off the picture of a year, and remembers it', async () => {
  const journal = await open();
  const year = today().slice(0, 4);
  for (const [title, minutes] of [
    ['Lantern Hollow', 95],
    ['Tidewatch', 30],
  ] as const) {
    const { id: gameId } = await journal.games.add({ title });
    await journal.sessions.add({
      id: title,
      gameId,
      place: null,
      doing: null,
      nextStep: null,
      accomplished: null,
      notes: 'A secret',
      playedAt: `${year}-02-10T12:00:00.000Z`,
      minutes,
    });
  }
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/numbers' });
  await press(`Look back on ${year}`);
  expect(
    await screen.findByLabelText(
      `${year} in games. 2 games. Busiest in February. 2 h played. Lantern Hollow. Tidewatch`,
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: /^Lantern Hollow/ }));
  expect(await screen.findByLabelText(`${year} in games. 1 game. 30 min played. Tidewatch`)).toBeTruthy();
  await fireEvent.press(screen.getByRole('switch', { name: 'How long I played' }));
  expect(await screen.findByLabelText(`${year} in games. 1 game. Tidewatch`)).toBeTruthy();
  expect(screen.queryByLabelText(/secret/i)).toBeNull();
  app.unmount();
  const after = await open('later');
  expect(await after.settings.get('yearHidesTime')).toBe('yes');
  await after.close();
});
