import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { GameDragger } from '@/components/game-drag';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const poses = async () => {
  const journal = await open();
  const games = new Map((await journal.games.list()).map(({ id, title }) => [id, title]));
  const found = (await journal.shelves.list()).map(({ id, pose }) => `${games.get(id)} ${pose}`).sort();
  await journal.close();
  return found;
};
const box = (title: string) => screen.findByRole('button', { name: new RegExp(`^${title}`) });
/** Until everything that was tapped is saved and has turned. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(400)));

it('opens a game with one tap and turns it with two, and it still stands that way later', async () => {
  const journal = await open();
  for (const title of ['Tidewatch', 'Glass Orchard']) await journal.games.add({ title });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const tidewatch = await box('Tidewatch');
  await fireEvent.press(tidewatch);
  await fireEvent.press(tidewatch);
  await settle();
  expect(app.getPathname()).toBe('/');
  await fireEvent.press(await box('Glass Orchard'));
  await waitFor(() => expect(app.getPathname()).toMatch(/^\/game\//));
  await act(async () => app.unmount());
  // The other one stayed as it was.
  expect((await poses()).filter((one) => one !== 'Glass Orchard cover')).toEqual(['Tidewatch spine']);
});

it('turns a whole shelf with its button, and VoiceOver turns one game', async () => {
  const journal = await open();
  for (const title of ['Tidewatch', 'Glass Orchard']) await journal.games.add({ title });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: "Spines on Haven't started" }));
  await settle();
  // The button says what comes next.
  expect(screen.getByRole('button', { name: "Stacks on Haven't started" })).toBeTruthy();
  const one = await box('Tidewatch');
  expect(one.props.accessibilityActions).toContainEqual(expect.objectContaining({ label: 'Turn' }));
  const { name } = one.props.accessibilityActions.find(({ label }: { label: string }) => label === 'Turn');
  await fireEvent(one, 'accessibilityAction', { nativeEvent: { actionName: name } });
  await settle();
  await act(async () => app.unmount());
  expect(await poses()).toEqual(['Glass Orchard spine', 'Tidewatch lying']);
});

it('goes back to plain covers with Simple', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/shelves' });
  await fireEvent.press(await screen.findByRole('radio', { name: /^Simple/ }));
  await settle();
  await act(async () => app.unmount());
  const home = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await box('Tidewatch')).toBeTruthy();
  expect(screen.queryByRole('button', { name: "Spines on Haven't started" })).toBeNull();
  await act(async () => home.unmount());
});

it('has a bookcase for each collection, with only the games in it', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.add({ title: 'Glass Orchard' });
  await journal.collections.save(null, { name: 'Rainy days', emoji: null, gameIds: [id] });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('tab', { name: 'All games' })).toBeSelected();
  // Nothing is a favorite yet, so there is no bookcase for them.
  expect(screen.queryByRole('tab', { name: 'Favorites' })).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Rainy days' }));
  await settle();
  expect(screen.getByRole('tab', { name: 'Rainy days' })).toBeSelected();
  expect(await box('Tidewatch')).toBeTruthy();
  expect(screen.getByRole('button', { name: "Spines on Haven't started" })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Glass Orchard/ })).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'All games' }));
  expect(await box('Glass Orchard')).toBeTruthy();
  await act(async () => app.unmount());
});

it('says so when a game dropped on another shelf changes the sort, and Undo takes both back', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const journal = await open();
  const { id: next } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.setStatus(next, { playState: 'beaten' });
  const game = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await box('Tidewatch');
  await act(async () =>
    serve.mock.lastCall![0].onDrop({
      game,
      from: 'notStarted',
      to: 'beaten',
      spot: { id: next, side: 'before' },
    }),
  );
  expect(await screen.findByText(/^Tidewatch: Beaten.*Sort is Custom now/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  await act(async () => app.unmount());
  const after = await open();
  expect((await after.games.find(game.id))?.playState).toBe('notStarted');
  expect(await after.settings.get('librarySort')).not.toBe('custom');
  await after.close();
});

it('cuts a spine from the cover, moves it, and brings the title back', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setPhoto(id, 'cover', { data: 'QUJD', width: 300, height: 400 });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/picture` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Cut it from the cover' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/crop`));
  await fireEvent.press(await screen.findByRole('button', { name: 'Zoom in' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await settle();
  await act(async () => app.unmount());

  const saved = await open();
  const game = (await saved.games.find(id))!;
  expect(game.spine).toBe(`${game.cover!.split('@')[0]}@0.5,0.5,1.2`);
  await saved.close();

  const again = await renderRouter('./src/app', { initialUrl: `/game/${id}/picture` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Show the title' }));
  await settle();
  await act(async () => again.unmount());
  const after = await open();
  expect((await after.games.find(id))!.spine).toBeNull();
  await after.close();
});
