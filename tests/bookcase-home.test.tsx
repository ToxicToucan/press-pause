import { Database } from '@/storage/database';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { GameDragger } from '@/components/library/drag/game-dragger';
import type { Game } from '@/domain/games/game';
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
/** On its shelf. The first one can be on the stand. */
const box = async (title: string) =>
  (await screen.findAllByRole('button', { name: new RegExp(`^${title}`) })).at(-1)!;
/** Until everything that was tapped is saved and has turned. */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(400)));

/** Holds up the box of a game, and turns it to its back. */
const summary = async (title: string) => {
  await fireEvent.press(await box(title));
  await fireEvent.press(await screen.findByRole('button', { name: 'Flip it to the back of the box' }));
  await settle();
};
/** A tap on what is held up: in the middle of it, or beside it. */
const tapHeld = async (x: number, y: number) => {
  const held = screen.getByTestId('held-up');
  const at = { nativeEvent: { pageX: x, pageY: y } };
  await fireEvent(held, 'responderGrant', at);
  await fireEvent(held, 'responderRelease', at);
};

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

/** Nothing can be measured here, so the page comes without the game going into its console first. */
const opens = (app: Awaited<ReturnType<typeof renderRouter>>, id: string) =>
  waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`), { timeout: 3000 });

it('does not play a game that is put back while it still turns around', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await summary('Tidewatch');
  await fireEvent.press(await screen.findByRole('button', { name: 'Open Tidewatch' }));
  await fireEvent.press((await screen.findAllByRole('button', { name: 'Put back' })).at(-1)!);
  // One after another, because each step begins with what the last one drew.
  for (let step = 0; step < 8; step += 1) await settle();
  expect(app.getPathname()).toBe('/');
  expect(screen.queryByTestId('up-close')).toBeNull();
  await act(async () => app.unmount());
});

it('shows the back of a box with Flip it, where it can be played, changed and put back', async () => {
  const [id] = await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await summary('Tidewatch');
  expect(app.getPathname()).toBe('/');
  expect(await screen.findByText('Ring the bell twice')).toBeTruthy();
  expect(screen.getByText('Found the lower dock')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Status, / }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'On hold' }));
  await settle();
  expect(await screen.findByLabelText('On hold, 1 game', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Start session/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Put back' }));
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  await summary('Tidewatch');
  await fireEvent.press(await screen.findByRole('button', { name: 'Open Tidewatch' }));
  await opens(app, id);
  // Back leads to the shelves, with that game on the stand. Its play state is as it was.
  await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
  await settle();
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  expect(await screen.findByRole('button', { name: 'Play Tidewatch' })).toBeTruthy();
  expect(await screen.findByLabelText('On hold, 1 game')).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  await act(async () => app.unmount());
});

it('puts a box back with the Home tab instead of scrolling the shelves behind it', async () => {
  await twoGames();
  await renderRouter('./src/app', { initialUrl: '/' });
  await summary('Tidewatch');
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: /^Home/, includeHiddenElements: true }));
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  expect(await box('Tidewatch')).toBeTruthy();
});

it('opens the current game from a held Home tab, and shows how its play state changed', async () => {
  const [tide] = await twoGames();
  const journal = await open();
  await journal.games.setStatus(tide, { playState: 'playing' });
  await journal.games.setStatus(tide, { playState: 'onHold' });
  await journal.games.setStatus(tide, { playState: 'playing' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Play Tidewatch' });
  await summary('Tidewatch');
  await fireEvent.press(screen.getByRole('button', { name: /^Status, / }));
  expect(await screen.findByText('Play state history')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
  await settle();
  await fireEvent(
    screen.getByRole('tab', { name: /^Home/, includeHiddenElements: true }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'current' } },
  );
  await opens(app, tide);
  await act(async () => app.unmount());
});

it('opens the game on the stand from a held Home tab, also one that is not being played', async () => {
  const [tide, glass] = await twoGames();
  const journal = await open();
  await journal.games.setStatus(tide, { playState: 'playing' });
  await journal.settings.set('nowPicked', `${glass} 2027-01-01T00:00:00.000Z`);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByRole('button', { name: 'Play Glass Orchard' })).toBeTruthy();
  await fireEvent(
    await screen.findByRole('tab', { name: /^Home/, includeHiddenElements: true }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'current' } },
  );
  await opens(app, glass);
  await act(async () => app.unmount());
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
  await summary('Tidewatch');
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

it('holds up the box of a game with a tap: it turns, opens and shuts, and goes back with a tap beside it', async () => {
  const [id] = await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  const held = await screen.findByRole('button', { name: 'Box of Tidewatch' });
  await settle();
  // Dragging only turns it.
  await fireEvent(held, 'responderGrant', { nativeEvent: { pageX: 300, pageY: 600 } });
  await fireEvent(held, 'responderMove', { nativeEvent: { pageX: 340, pageY: 600 } });
  await fireEvent(held, 'responderRelease', { nativeEvent: { pageX: 340, pageY: 600 } });
  expect(held).not.toBeExpanded();
  const middle = { x: 375, y: 670 };
  const disc = { x: 480, y: 670 };
  await tapHeld(middle.x, middle.y);
  expect(screen.getByRole('button', { name: 'Box of Tidewatch' })).toBeExpanded();
  // One on the disc shuts it too, and doesn't play the game.
  await settle();
  await tapHeld(disc.x, disc.y);
  expect(screen.getByRole('button', { name: 'Box of Tidewatch' })).not.toBeExpanded();
  await settle();
  expect(app.getPathname()).toBe('/');
  await tapHeld(middle.x, middle.y);
  await act(async () => screen.getByTestId('held-up').props.onAccessibilityTap());
  expect(screen.getByRole('button', { name: 'Box of Tidewatch' })).not.toBeExpanded();
  // The one beside it on the shelf.
  await fireEvent.press(screen.getByRole('button', { name: /^(Next game|Game before)$/ }));
  await settle();
  expect(await screen.findByRole('button', { name: 'Box of Glass Orchard' })).toBeTruthy();
  await settle();
  await tapHeld(3, 1300);
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  expect(app.getPathname()).toBe('/');
  // Two quick taps on a shelf go to the back, and two on the box go straight into the game.
  await fireEvent.press(await box('Tidewatch'));
  await tapHeld(0, 0);
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn it around' }));
  await settle();
  await tapHeld(middle.x, middle.y);
  await tapHeld(middle.x, middle.y);
  await opens(app, id);
  await act(async () => app.unmount());
});

it('asks before the bin beside a held up box deletes its game', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await box('Tidewatch'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));
  expect(screen.getByText('Delete Tidewatch?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep it' }));
  expect(screen.queryByText('Delete Tidewatch?')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
  expect(await screen.findByText('Deleted Tidewatch')).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('up-close')).toBeNull());
  await act(async () => app.unmount());
});

it('chooses only the game that was held and let go, turns it with a swipe, and a tap goes on as before', async () => {
  await twoGames();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const at = (pageX: number) => ({ nativeEvent: { pageX, pageY: 300, touches: [{ pageX, pageY: 300 }] } });
  const holdStill = async (title: string) => {
    const game = await box(title);
    await fireEvent(game, 'touchStart', at(60));
    await act(async () => void (await jest.advanceTimersByTimeAsync(400)));
    await fireEvent(game, 'longPress');
    await fireEvent(game, 'touchEnd', at(60));
    await settle();
  };
  await holdStill('Tidewatch');
  await holdStill('Glass Orchard');
  expect(screen.getAllByRole('button', { selected: true })).toHaveLength(1);
  expect(screen.queryAllByRole('checkbox')).toEqual([]);
  const chosen = await box('Glass Orchard');
  await fireEvent(chosen, 'touchStart', at(60));
  await fireEvent(chosen, 'touchMove', at(100));
  await fireEvent(chosen, 'touchEnd', at(100));
  await settle();
  await waitFor(async () =>
    expect((await poses()).filter((one) => !one.endsWith('cover'))).toEqual(['Glass Orchard spine']),
  );
  expect(screen.queryByTestId('up-close')).toBeNull();
  const other = await box('Tidewatch');
  await fireEvent(other, 'touchStart', at(60));
  await fireEvent(other, 'touchEnd', at(60));
  await summary('Tidewatch');
  expect(await screen.findByRole('button', { name: 'Open Tidewatch' })).toBeTruthy();
  await act(async () => app.unmount());
});

it('lets a shelf scroll again when a swipe lays the game on a stack, where it is drawn anew', async () => {
  const [tide, glass] = await twoGames();
  const journal = await open();
  await journal.shelves.turn('notStarted', [tide], 'lying');
  await journal.shelves.turn('notStarted', [glass], 'spine');
  await journal.close();
  const shelf = { isStill: false };
  const addPlanner = GameDragger.prototype.addPlanner;
  jest.spyOn(GameDragger.prototype, 'addPlanner').mockImplementation(function (
    this: GameDragger,
    id,
    planner,
  ) {
    const still = (isOn: boolean) => {
      shelf.isStill = isOn;
      planner?.still(isOn);
    };
    addPlanner.call(this, id, planner && { ...planner, still });
  });
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const at = (pageX: number) => ({ nativeEvent: { pageX, pageY: 300, touches: [{ pageX, pageY: 300 }] } });
  for (const title of ['Glass Orchard', 'Tidewatch']) {
    const game = await box(title);
    await fireEvent(game, 'touchStart', at(60));
    await act(async () => void (await jest.advanceTimersByTimeAsync(400)));
    await fireEvent(game, 'longPress');
    await fireEvent(game, 'touchEnd', at(60));
    await settle();
    await fireEvent(game, 'touchStart', at(60));
    expect(shelf.isStill).toBe(true);
    // Off the stack and onto it again. The end of the touch only reaches what is still there.
    await fireEvent(game, 'touchMove', at(100));
    await settle();
    if (await box(title).then((now) => now === game)) await fireEvent(game, 'touchEnd', at(100));
    expect(shelf.isStill).toBe(false);
  }
  jest.restoreAllMocks();
  await act(async () => app.unmount());
});

it('turns everything that is selected with the button that comes up beside the names', async () => {
  const [tide] = await twoGames();
  const journal = await open();
  await journal.shelves.turn('notStarted', [tide], 'spine');
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'View' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Select games' }));
  expect(screen.queryByRole('button', { name: /^Turn .*selected/ })).toBeNull();
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Tidewatch/ }));
  expect(await screen.findByRole('button', { name: 'Turn the selected game' })).toBeTruthy();
  await fireEvent.press(await screen.findByRole('checkbox', { name: /^Glass Orchard/ }));
  const turn = () => fireEvent.press(screen.getByRole('button', { name: 'Turn 2 selected games' }));
  const stands = async (pose: string) =>
    waitFor(async () =>
      expect((await poses()).sort()).toEqual([`Glass Orchard ${pose}`, `Tidewatch ${pose}`]),
    );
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
  await summary('Tidewatch');
  await fireEvent.press(await screen.findByRole('button', { name: 'More for Tidewatch' }));
  // Only what isn't on the back already.
  for (const name of ['Recap', 'Start session', 'Collections', 'Share', 'Archive'])
    expect(screen.getByRole('button', { name, includeHiddenElements: true })).toBeTruthy();
  for (const name of ['Open', '+ Note'])
    expect(screen.queryByRole('button', { name, includeHiddenElements: true })).toBeNull();
  expect(screen.queryByRole('radio', { name: 'Playing', includeHiddenElements: true })).toBeNull();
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
  for (const title of ['Tidewatch', 'Glass Orchard', 'Red Relay'])
    games.push(await journal.games.add({ title }));
  await journal.games.setStatus(games[2].id, { playState: 'playing' });
  await journal.games.saveQueue([games[2].id]);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'View' }));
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
    host().onDropMany!({
      games: two,
      from: 'notStarted',
      to: 'playing',
      spot: { id: games[2].id, side: 'after' },
    }),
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
  await journal.shelves.turn(
    'notStarted',
    games.map(({ id }) => id),
    'lying',
  );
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

it('puts a game back in its own spot when Undo takes a drop on another shelf back', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const journal = await open();
  const { id: there } = await journal.games.add({ title: 'Glass Orchard' });
  await journal.games.setStatus(there, { playState: 'beaten' });
  const { id: last } = await journal.games.add({ title: 'Salt Signal' });
  const game = await journal.games.add({ title: 'Tidewatch' });
  const order = [game.id, last, there].join();
  await journal.settings.set('librarySort', 'custom');
  await journal.settings.set('libraryOrder', order);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await box('Tidewatch');
  await act(async () =>
    serve.mock.lastCall![0].onDrop({
      game,
      from: 'notStarted',
      to: 'beaten',
      spot: { id: there, side: 'after' },
    }),
  );
  expect(await screen.findByText(/^Tidewatch: Beaten/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();
  await act(async () => app.unmount());
  const after = await open();
  expect(await after.settings.get('libraryOrder')).toBe(order);
  await after.close();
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
  const told = jest.spyOn(Database.prototype, 'transaction');
  await act(async () =>
    serve.mock.lastCall![0].onDrop({
      game,
      from: 'notStarted',
      to: 'beaten',
      spot: { id: next, side: 'before' },
    }),
  );
  expect(await screen.findByText(/^Tidewatch: Beaten.*Sort is Custom now/)).toBeTruthy();
  // Screens hear of the order and the play state together, or the shelves jump in between.
  expect(told).toHaveBeenCalledTimes(1);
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

it('takes a drop on another shelf back with Undo, and Redo moves it again', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const [, glass] = await twoGames();
  const journal = await open();
  const game = (await journal.games.find(glass))!;
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await box('Glass Orchard');
  const step = (name: RegExp) => screen.queryByRole('button', { name });
  expect(step(/^Undo: /)).toBeNull();
  await act(async () =>
    serve.mock.lastCall![0].onDrop({ game, from: 'notStarted', to: 'onHold', spot: null }),
  );
  expect(await screen.findByLabelText('On hold, 1 game')).toBeTruthy();
  await fireEvent.press(step(/^Undo: /)!);
  await waitFor(() => expect(screen.queryByLabelText('On hold, 1 game')).toBeNull());
  await fireEvent.press(await screen.findByRole('button', { name: /^Redo: / }));
  expect(await screen.findByLabelText('On hold, 1 game')).toBeTruthy();
  await settle();
  await act(async () => app.unmount());
  const after = await open();
  expect(await after.games.find(glass)).toMatchObject({ playState: 'onHold' });
  await after.close();
});

it('plays a game on the stand and leaves its play state alone, and dropped there it is Playing', async () => {
  const serve = jest.spyOn(GameDragger.prototype, 'serve');
  const [tide, glass] = await twoGames();
  const states = async () => {
    const journal = await open();
    const list = await journal.games.list();
    await journal.close();
    return [tide, glass].map((id) => list.find((game) => game.id === id)?.playState);
  };
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  // Nothing is being played yet.
  expect(await screen.findByRole('button', { name: 'Pick a game to play' })).toBeTruthy();
  await fireEvent.press(await box('Tidewatch'));
  await fireEvent.press(await screen.findByRole('button', { name: /^Play/ }));
  await opens(app, tide);
  await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
  expect(await screen.findByRole('button', { name: 'Play Tidewatch' })).toBeTruthy();
  expect(await states()).toEqual(['notStarted', 'notStarted']);
  await settle();

  const journal = await open();
  const game = (await journal.games.find(glass))!;
  await journal.close();
  const host = serve.mock.lastCall![0];
  await act(async () => host.onDrop({ game, from: 'notStarted', to: 'stand', spot: null }));
  await opens(app, glass);
  await waitFor(async () => expect(await states()).toEqual(['notStarted', 'playing']));
  await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
  expect(await screen.findByRole('button', { name: 'Play Glass Orchard' })).toBeTruthy();
  await settle();
  await act(async () => app.unmount());
});
