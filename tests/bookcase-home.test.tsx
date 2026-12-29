import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { GameDragger } from '@/components/game-drag';
import type { Game } from '@/domain/game';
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

const twoGames = async () => {
  const journal = await open();
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard']) ids.push((await journal.games.add({ title })).id);
  await journal.sessions.add({
    id: 'last',
    gameId: ids[0],
    place: null,
    doing: null,
    nextStep: 'Ring the bell twice',
    nextTodoId: null,
    accomplished: null,
    notes: 'Found the lower dock',
    playedAt: '2026-01-02T10:00:00.000Z',
    minutes: 30,
  });
  await journal.close();
  return ids;
};

it('brings the back of a box up close with a tap, where it can be played, changed and put back', async () => {
  const [id] = await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  await settle();
  expect(app.getPathname()).toBe('/');
  expect(await screen.findByText('Ring the bell twice')).toBeTruthy();
  expect(screen.getByText('Found the lower dock')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Status, / }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'On hold' }));
  await settle();
  expect(await screen.findByLabelText('On hold, 1 game', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Start session/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Put it back' }));
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  await fireEvent.press(await box('Tidewatch'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Open Tidewatch' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  // Back shuts the case again, and its back is still up close.
  await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
  await settle();
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  expect(screen.queryByTestId('opening-case', { includeHiddenElements: true })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Put it back' }));
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  await act(async () => app.unmount());
});

it('puts a box back with the Home tab instead of scrolling the shelves behind it', async () => {
  await twoGames();
  await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  await settle();
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: /^Home/, includeHiddenElements: true }));
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  expect(await box('Tidewatch')).toBeTruthy();
});

it('takes a quick note on the back of a box, and Undo takes it out again', async () => {
  const [id] = await twoGames();
  const notes = async () => {
    const journal = await open();
    const found = (await journal.entries.list(id)).map(({ text }) => text);
    await journal.close();
    return found;
  };
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  await settle();
  await fireEvent.changeText(await screen.findByLabelText('Quick note'), 'The bell is hollow');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  await settle();
  await waitFor(async () => expect(await notes()).toEqual(['The bell is hollow']));
  expect(await screen.findByText('Note saved')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  await waitFor(async () => expect(await notes()).toEqual([]));
  expect(screen.getByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  await act(async () => app.unmount());
});

it('turns a game on its shelf with two taps, again with each tap after that, and never shows its back', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const tap = async (title: string) => fireEvent.press(await box(title));
  await tap('Tidewatch');
  await tap('Tidewatch');
  expect(screen.getByRole('button', { name: /^Tidewatch/ })).toBeTruthy();
  await tap('Tidewatch');
  await settle();
  expect(screen.queryByTestId('up-close')).toBeNull();
  await waitFor(async () => expect((await poses()).filter((one) => !one.endsWith('cover'))).toEqual(['Tidewatch lying']));
  expect(app.getPathname()).toBe('/');
  await act(async () => app.unmount());
});

it('chooses only the game that was held and let go, for the round arrow, and a tap goes on as before', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const at = { nativeEvent: { pageX: 60, pageY: 300, touches: [{ pageX: 60, pageY: 300 }] } };
  const holdStill = async (title: string) => {
    const game = await box(title);
    await fireEvent(game, 'touchStart', at);
    await act(async () => void (await jest.advanceTimersByTimeAsync(400)));
    await fireEvent(game, 'longPress');
    await fireEvent(game, 'touchEnd', at);
    await settle();
  };
  await holdStill('Tidewatch');
  await holdStill('Glass Orchard');
  expect(screen.getAllByRole('button', { selected: true })).toHaveLength(1);
  expect(screen.queryAllByRole('checkbox')).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Turn the selected game' }));
  await settle();
  await waitFor(async () => expect((await poses()).filter((one) => !one.endsWith('cover'))).toEqual(['Glass Orchard spine']));
  expect(screen.queryByTestId('up-close')).toBeNull();
  await fireEvent.press(await box('Tidewatch'));
  await settle();
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Turn the selected game', includeHiddenElements: true })).toBeNull();
  await act(async () => app.unmount());
});

it('turns everything that is selected with the button that comes up beside the names', async () => {
  const [tide] = await twoGames();
  const journal = await open();
  await journal.shelves.turn('notStarted', [tide], 'spine');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Select games' }));
  expect(screen.queryByRole('button', { name: /^Turn .*selected/ })).toBeNull();
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Tidewatch/ }));
  expect(await screen.findByRole('button', { name: 'Turn the selected game' })).toBeTruthy();
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Glass Orchard/ }));
  const turn = () => fireEvent.press(screen.getByRole('button', { name: 'Turn 2 selected games' }));
  const stands = async (pose: string) =>
    waitFor(async () => expect((await poses()).sort()).toEqual([`Glass Orchard ${pose}`, `Tidewatch ${pose}`]));
  // They stood differently, so first all of them show their covers.
  await turn();
  await settle();
  await turn();
  await settle();
  await stands('spine');
  expect(await screen.findByRole('checkbox', { name: /^Tidewatch/, checked: true })).toBeTruthy();
  // One Undo for both taps.
  expect(screen.getByText('Turned 2 games')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  await settle();
  expect(await poses()).toEqual(['Tidewatch spine']);
  await act(async () => app.unmount());
});

it('takes the box away with its game, and Undo puts it on the shelf', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  await fireEvent.press(await screen.findByRole('button', { name: 'More for Tidewatch' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete', includeHiddenElements: true }));
  await screen.findByText('Deleted Tidewatch');
  expect(screen.queryByTestId('up-close')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(await box('Tidewatch')).toBeTruthy();
  expect(screen.queryByTestId('up-close')).toBeNull();
  await act(async () => app.unmount());
});

it('moves the selected games together and takes them out together, each with one Undo', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const journal = await open();
  const games: Game[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard', 'Red Relay']) games.push(await journal.games.add({ title }));
  await journal.games.setStatus(games[2].id, { playState: 'playing' });
  await journal.games.saveQueue([games[2].id]);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Select games' }));
  // Everything stays where it is, so a game can stand in Up next and on its own shelf.
  expect(await screen.findAllByRole('checkbox', { name: /^Red Relay/ })).toHaveLength(2);
  for (const title of [/^Tidewatch/, /^Glass Orchard/])
    await fireEvent.press(screen.getByRole('checkbox', { name: title }));
  expect(screen.getByText('2 selected')).toBeTruthy();
  const host = () => serve.mock.lastCall![0];
  const two = games.slice(0, 2);
  const states = async () => {
    const now = await open();
    const list = await now.games.list();
    await now.close();
    return games.map(({ id }) => list.find((game) => game.id === id)?.playState ?? 'gone');
  };
  await act(async () =>
    host().onDropMany!({ games: two, from: 'notStarted', to: 'playing', spot: { id: games[2].id, side: 'after' } }),
  );
  expect(await screen.findByText('2 games: Playing. Sort is Custom now')).toBeTruthy();
  expect(await states()).toEqual(['playing', 'playing', 'playing']);
  expect(screen.getByText('0 selected')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  expect(await states()).toEqual(['notStarted', 'notStarted', 'playing']);

  await act(async () => host().onDropMany!({ games: two, from: 'notStarted', to: 'upNext', spot: null }));
  expect(await screen.findByText('Added 2 games to Up next')).toBeTruthy();
  await act(async () => host().manyToBin!(two, 'upNext').onDrop());
  expect(await screen.findByText('Took 2 games out of Up next')).toBeTruthy();
  await act(async () => host().manyToBin!(two, 'notStarted').onDrop());
  expect(await screen.findByText('Deleted 2 games')).toBeTruthy();
  expect(await states()).toEqual(['gone', 'gone', 'playing']);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  expect(await states()).toEqual(['notStarted', 'notStarted', 'playing']);
  await act(async () => app.unmount());
});

it('keeps a game beside the stack it was laid next to, and Undo stacks it again', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const journal = await open();
  const games: Game[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard']) games.push(await journal.games.add({ title }));
  await journal.shelves.turn('notStarted', games.map(({ id }) => id), 'lying');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await box('Tidewatch');
  const beside = async () => {
    const now = await open();
    const list = await now.shelves.list();
    await now.close();
    return list.filter(({ apart }) => apart).map(({ id }) => id);
  };
  const [first, last] = [games[1], games[0]];
  await act(async () =>
    serve.mock.lastCall![0].onDrop({
      game: last,
      from: 'notStarted',
      to: 'notStarted',
      spot: { id: first.id, side: 'after' },
      apart: true,
    }),
  );
  await settle();
  expect(await beside()).toEqual([last.id]);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  expect(await beside()).toEqual([]);
  await act(async () => app.unmount());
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

it('goes back to plain covers with No bookcase', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/shelves' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'No bookcase' }));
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
