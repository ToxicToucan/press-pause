/** Moves games on the real Home in no sensible order, and goes back and forth through all of it with Undo and Redo.
 * More rounds with `FIRST_SEED=1 SEEDS=40`, about four seconds each. */

import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { GameDragger, type Host, type ShelfId } from '@/components/library/drag/game-dragger';
import { playStates, type PlayState } from '@/domain/games/game';
import { sortGames, toLibraryOrder, toLibrarySort } from '@/domain/games/library';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice } from './player';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
// The box that goes into the console would open the game's page, and this stays on Home.
jest.mock('@/components/bookcase/console-play', () => ({
  useConsolePlay: () => ({
    wanted: null,
    isBusy: false,
    isIn: () => false,
    isOn: false,
    isLidUp: false,
    play: () => undefined,
    layer: null,
  }),
}));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

/** All that one can see of the shelves: what is on them, in which order, and how it stands. */
async function look(journal: Journal) {
  const games = await journal.games.list();
  const sort = toLibrarySort(await journal.settings.get('librarySort'));
  const order = toLibraryOrder(await journal.settings.get('libraryOrder'));
  const placed = await journal.shelves.list();
  const standing = (shelf: ShelfId, id: string) => {
    const { pose = 'cover', apart = false } =
      placed.find((one) => one.shelf === shelf && one.id === id) ?? {};
    return `${pose}${apart ? ' apart' : ''}`;
  };
  return {
    sort,
    picked: (await journal.settings.get('nowPicked'))?.split(' ')[0] ?? '',
    shelves: sortGames(games, sort, order).map(
      ({ id, title, playState, finishedOn, favorite, collectionIds }) =>
        [title, playState, standing(playState, id), finishedOn, favorite, collectionIds.join()].join(' '),
    ),
    queue: games
      .filter(({ queuePosition }) => queuePosition !== null)
      .sort((a, b) => a.queuePosition! - b.queuePosition!)
      .map(({ id, title }) => `${title} ${standing('upNext', id)}`),
  };
}

const states = Object.keys(playStates) as PlayState[];
const seeds = Number(process.env.SEEDS ?? 2);
const first = Number(process.env.FIRST_SEED ?? 1);

it.each(Array.from({ length: seeds }, (_, index) => first + index))(
  'takes back everything that is done with games on Home, and does it again, seed %i',
  async (seed) => {
    const { roll, pick, some } = dice(seed);
    const journal = await openJournal(openNodeDriver(path()), fakeTools());
    for (const title of ['Ash', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir']) {
      const { id } = await journal.games.add({ title }, { playState: pick(states) });
      if (roll() < 0.4) await journal.games.setQueued(id, true);
      await journal.shelves.turn(pick(states), [id], pick(['spine', 'lying'] as const));
    }
    await journal.collections.save(null, { name: 'Cozy', gameIds: [] });
    const picked = pick(await journal.games.list());
    await journal.settings.set('nowPicked', `${picked.id} 2027-01-01T00:00:00.000Z`);
    let host: Host | undefined;
    const serve = GameDragger.prototype.serve;
    jest.spyOn(GameDragger.prototype, 'serve').mockImplementation(function (this: GameDragger, next: Host) {
      host = next;
      serve.call(this, next);
    });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await waitFor(() => expect(host).toBeTruthy());
    const settle = () =>
      act(async () => void (await jest.advanceTimersByTimeAsync(roll() < 0.3 ? 4000 : 200)));
    const button = (name: 'Undo' | 'Redo') =>
      screen.queryAllByRole('button', { name: new RegExp(`^${name}: `), includeHiddenElements: true })[0];
    const words = () => button('Undo')?.props.accessibilityLabel as string | undefined;
    await settle();
    const log: string[] = [];
    const move = async () => {
      const games = await journal.games.list();
      const lists = await journal.collections.list();
      const game = pick(games);
      const other = pick(games);
      const queued = game.queuePosition !== null;
      const from: ShelfId = queued && roll() < 0.4 ? 'upNext' : game.playState;
      const to: ShelfId = pick([...states, from, from, 'upNext']);
      const isThere = to === 'upNext' ? other.queuePosition !== null : other.playState === to;
      const spot =
        other.id !== game.id && isThere && host!.canPlace(from, to)
          ? { id: other.id, side: pick(['before', 'after'] as const) }
          : null;
      const pose = roll() < 0.3 ? pick(['cover', 'spine', 'lying'] as const) : undefined;
      const apart = pose === 'lying' && roll() < 0.5;
      const kind = roll();
      const group = some(games);
      const onStand = games.find(({ playState }) => playState === 'playing');
      if (kind < 0.1 && onStand) {
        const next = pick(['playing', 'onHold', 'upNext'] as const);
        log.push(`${onStand.title} stand > ${next}`);
        host!.onDrop({ game: onStand, from: 'stand', to: next, spot: null });
      } else if (kind < 0.2) {
        log.push(`${game.title} ${from} > stand`);
        host!.onDrop({ game, from, to: 'stand', spot: null });
      } else if (kind < 0.7) {
        log.push(`${game.title} ${from} > ${to} ${JSON.stringify({ spot, pose, apart })}`);
        host!.onDrop({ game, from, to, spot, apart, pose });
      } else if (kind < 0.8 && group.length > 1) {
        log.push(`many ${group.map(({ title }) => title)} > ${to} ${JSON.stringify(spot)}`);
        const isOut = spot && !group.some(({ id }) => id === spot.id);
        host!.onDropMany!({ games: group, from, to, spot: isOut ? spot : null });
      } else if (kind < 0.9) {
        log.push(`named ${game.title}`);
        const id = pick(['favorites', `in:${lists[0].id}`]);
        if (host!.nameFor!([game], id)?.isIn === false) host!.onNamed!([game], id);
      } else {
        log.push(`bin ${game.title} ${from}`);
        host!.toBin(game, from)!.onDrop();
      }
    };
    try {
      for (let round = 0; round < 3; round++) {
        const seen = [await look(journal)];
        for (let step = 0; step < 6; step++) {
          await act(async () => move());
          await settle();
          const now = await look(journal);
          const isSame = JSON.stringify(now) === JSON.stringify(seen.at(-1));
          log.push(isSame ? '  nothing' : `  ${words()}`);
          if (!isSame) seen.push(now);
        }
        const way = async (name: 'Undo' | 'Redo', expected: unknown) => {
          log.push(`${name} ${button(name)?.props.accessibilityLabel}`);
          await fireEvent.press(button(name));
          await settle();
          expect(await look(journal)).toEqual(expected);
        };
        let at = seen.length - 1;
        while (at > 0) await way('Undo', seen[--at]);
        while (at < seen.length - 1) await way('Redo', seen[++at]);
      }
    } catch (error) {
      console.log(`seed ${seed}\n${log.join('\n')}`);
      throw error;
    } finally {
      await act(async () => app.unmount());
      await journal.close();
      jest.restoreAllMocks();
    }
  },
  60_000,
);
