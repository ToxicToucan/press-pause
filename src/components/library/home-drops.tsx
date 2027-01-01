/**
 * What happens on Home when a game is dropped somewhere: on its shelf, another shelf, the stand, a
 * bookcase's name or the bin.
 */

import type { PropsWithChildren } from 'react';
import type { ViewStyle } from 'react-native';

import { placeId, placeIds, type DropSpot } from '@/domain/basics/boxes';
import type { Collection } from '@/domain/games/collection';
import { playStates, type Game } from '@/domain/games/game';
import {
  collectionOf,
  filterGames,
  sortGames,
  type LibraryFilter,
  type LibrarySort,
  type NowPicked,
} from '@/domain/games/library';
import type { Pose } from '@/domain/shelves/shelf';
import { countGames } from '@/domain/games/year';
import type { useShelfPoses } from '@/state/shelf-poses';
import type { Journal } from '@/storage/journal';
import type { TakeBack } from '@/storage/many-games';
import type { Binning } from '@/components/touch/trash-bin';
import type { OfferUndo } from '@/components/ui/undo';
import { GameDragArea } from './drag/drag-area';
import type { GameDragger, GameDrop, Host, ManyDrop, ShelfId } from './drag/game-dragger';
import type { useStatusChange } from './status-menu';

/** What Home shows at this moment, and what it lends to the moves. */
type Home = {
  journal: Journal['games'];
  settings: Journal['settings'];
  lists: Journal['collections'];
  many: Journal['many'];
  /** Every game, and those in view in the order they show. */
  games: Game[];
  shown: Game[];
  /** Up next, in its own order. */
  queue: Game[];
  sort: LibrarySort;
  /** The order called Custom, as IDs. */
  order: string[];
  filter: LibraryFilter;
  collections: Collection[];
  bookcases: { id: LibraryFilter; name: string }[];
  poses: NonNullable<ReturnType<typeof useShelfPoses>>;
  /** The game picked with Switch game, and the one on the stand. */
  picked: NowPicked | null;
  onStand: Game | null | undefined;
  isBookcase: boolean;
  isPicking: boolean;
  /** Saves something, and offers to try again when that fails. */
  attempt: (save: () => Promise<unknown>, then?: () => void) => void;
  offer: OfferUndo;
  changeStatus: ReturnType<typeof useStatusChange>;
  playIt: (game: Game) => void;
  /** Only puts it on the stand, for Redo. */
  putOnStand: (game: Game) => void;
  clearPicked: () => void;
  /** Another game may take the stand from now on. */
  letGoOfStand: () => void;
  /** Goes to the bookcase with every game. */
  showAll: () => void;
  /** The box that was put down shows that it can be turned. */
  choose: (chosen: { shelf: ShelfId; id: string }) => void;
  /** Its back comes up close. */
  onFlip: Host['onFlip'];
  matches: boolean;
  onStay: Host['onStay'];
  /** How the page scrolls, and where the shelves begin. */
  page: Pick<Host, 'still' | 'scrollBy' | 'top'>;
  /** Does this move once more, after Undo. */
  again?: () => void;
};

/** What is done to games by dragging them. Each can be done again after it was taken back. */
function repeatable(home: Home): Host {
  const at = (again: () => void, isAgain: boolean): Host =>
    homeMoves({
      ...home,
      again,
      playIt: isAgain ? home.putOnStand : home.playIt,
      offer: (message, undo, more) =>
        home.offer(message, undo, typeof more === 'string' ? more : { again, ...more }),
    });
  const act = (run: (host: Host) => void, isAgain = false) => run(at(() => act(run, true), isAgain));
  const host = homeMoves(home);
  const { toBin, manyToBin } = host;
  return {
    ...host,
    onDrop: (drop) => act(({ onDrop }) => onDrop(drop)),
    onDropMany: (drop) => act(({ onDropMany }) => onDropMany?.(drop)),
    onNamed: (some, id) => act(({ onNamed }) => onNamed?.(some, id)),
    toBin: (game, from) => {
      const bin = toBin(game, from);
      return bin && { ...bin, onDrop: () => act((next) => next.toBin(game, from)?.onDrop()) };
    },
    manyToBin: (some, from) => {
      const bin = manyToBin!(some, from);
      return { ...bin, onDrop: () => act((next) => next.manyToBin?.(some, from)?.onDrop()) };
    },
  };
}

/**
 * What happens when a dragged game is let go on Home. The dragger in `drag/` knows where the finger is and
 * which shelf is under it, and nothing about what that means. This says what it means: another play state,
 * another place in the order, Up next, another bookcase or the bin. Each move is saved first, and then
 * offers the way back, which puts everything back that the move changed.
 */
function homeMoves(home: Home): Host {
  const { journal, settings, lists, many, games, shown, queue, sort, order, filter } = home;
  const { collections, bookcases, poses, picked, onStand, isBookcase, isPicking } = home;
  const { attempt, offer, changeStatus, playIt, clearPicked, letGoOfStand, showAll, onStay, page } = home;
  const { again } = home;
  const isWhole = filter === 'all';
  const collectionId = collectionOf(filter);

  const reorder = (id: string, spot: DropSpot) => {
    const before = sortGames(filterGames(games, 'all'), sort, order).map((game) => game.id);
    const next = placeId(before, id, spot);
    return { next, isSame: next.join() === before.join() };
  };
  // Screens hear only of the last save, or the shelves would show what is halfway in between.
  const saveOrder = async (ids: string[], next: LibrarySort, isLast: boolean) => {
    if (next !== sort) await settings.setQuietly('librarySort', next);
    await settings[isLast ? 'set' : 'setQuietly']('libraryOrder', ids.join());
  };
  const undoOrder = async (isLast = true) => {
    await settings.setQuietly('librarySort', sort);
    await settings[isLast ? 'set' : 'setQuietly']('libraryOrder', order.join());
  };
  /**
   * Turns a game on its shelf, and lays it beside a stack or on it again. Gives how to take that back, or
   * null when it stands so already.
   */
  const setDown = (shelf: ShelfId, id: string, pose?: Pose, isApart = false) => {
    if (!isBookcase || shelf === 'all' || shelf === 'stand') return null;
    const [wasPose, wasApart] = [poses.of(shelf)(id), poses.apartOn(shelf)(id)];
    const turns = pose !== undefined && pose !== wasPose;
    if (turns) poses.stand(shelf, [id], pose);
    if (wasApart !== isApart) poses.setApart(shelf, id, isApart);
    if (!turns && wasApart === isApart) return null;
    return () => {
      if (turns) poses.stand(shelf, [id], wasPose);
      if (wasApart !== isApart) poses.setApart(shelf, id, wasApart);
    };
  };
  /** On the stand or on the little console, a game is being played from then on. */
  const dropOnStand = (game: Game) => {
    playIt(game);
    const undo = () => standAgain(game.playState === 'playing');
    if (game.playState !== 'playing')
      attempt(async () => void (await changeStatus(game, 'playing', { undo, again })));
    else if (onStand?.id !== game.id) offer(`${game.title} is on the stand`, undo, { quiet: true });
  };
  /** The one that was picked for the stand before is there again. */
  const standAgain = async (isLast: boolean) => {
    letGoOfStand();
    await settings[isLast ? 'set' : 'setQuietly']('nowPicked', picked ? `${picked.id} ${picked.at}` : '');
  };
  /** A game was let go. Where it was and where it is now say what that means. */
  const drop = ({ game, from, to, spot, apart, pose: turnedTo }: GameDrop) => {
    const { id, title } = game;
    if (to === 'stand') {
      if (!isWhole) {
        showAll();
      }
      return dropOnStand(game);
    }
    if (from === 'stand') {
      // Off the stand, so another one that is being played gets there.
      letGoOfStand();
      if (picked?.id === id)
        attempt(
          () => settings.set('nowPicked', ''),
          () => {
            if (to === game.playState)
              offer(`${title} is off the stand`, () => standAgain(true), { quiet: true });
          },
        );
      if (to === game.playState) return;
    }
    // Still in sight after it landed, it can be turned right away.
    if (isBookcase && to !== 'all' && !isPicking) home.choose({ shelf: to, id });
    // It stands on a new shelf the way it was carried there.
    const carried =
      from === 'all' || to === from ? undefined : poses.of(from === 'stand' ? game.playState : from)(id);
    const standBack = setDown(to, id, turnedTo ?? carried, apart);
    const offerStandBack = () => {
      if (standBack) offer(`${turnedTo ? 'Turned' : 'Moved'} ${title}`, async () => standBack());
    };
    if (to === 'upNext') {
      const line = queue.map((one) => one.id);
      const next = spot ? placeId(line, id, spot) : [...line.filter((one) => one !== id), id];
      if (next.join() === line.join()) {
        if (from !== 'stand' || picked?.id !== id) return offerStandBack();
        return offer(`${title} is off the stand`, async () => {
          standBack?.();
          await standAgain(true);
        });
      }
      attempt(
        () => journal.saveQueue(next),
        () =>
          offer(line.includes(id) ? `Moved ${title}` : `Added ${title} to Up next`, async () => {
            standBack?.();
            if (from === 'stand') await standAgain(false);
            await journal.saveQueue(line);
          }),
      );
      return;
    }
    const move = spot && reorder(id, spot);
    // Out of Up next onto the shelf it is on anyway, only its place there can change.
    if (to === from || to === game.playState) {
      if (!move || move.isSame) return offerStandBack();
      attempt(
        () => saveOrder(move.next, 'custom', true),
        () =>
          offer(sort === 'custom' ? `Moved ${title}` : `Moved ${title}. Sort is Custom now`, async () => {
            standBack?.();
            await undoOrder();
          }),
      );
      return;
    }
    if (to === 'all') return;
    attempt(async () => {
      if (move) await saveOrder(move.next, 'custom', false);
      // It stays where it was put, so the games aren't sorted by themselves any more.
      const words = sort === 'custom' ? undefined : 'Sort is Custom now';
      const undo = async () => {
        standBack?.();
        if (move) await undoOrder(false);
        if (from === 'stand') await standAgain(false);
      };
      await changeStatus(game, to, { words: move ? words : undefined, undo, again });
    });
  };
  /** The selected games that were dragged together. They stand side by side, and one Undo takes all of it back. */
  const dropMany = ({ games: some, to, spot }: ManyDrop) => {
    const ids = some.map(({ id }) => id);
    const count = countGames(some.length);
    if (to === 'all' || to === 'stand') return;
    const standBacks = some.map(({ id, playState, queuePosition }) => {
      // They stand on the new shelf the way they did on the old one.
      const pose = poses.of(
        to !== 'upNext' && queuePosition !== null && playState === to ? 'upNext' : playState,
      )(id);
      const isNew = to === 'upNext' ? queuePosition === null : playState !== to;
      return setDown(to, id, isNew ? pose : undefined);
    });
    const standBack = () => standBacks.forEach((back) => back?.());
    /** They are where they were, but some may lie another way now. */
    const offerStandBacks = () => {
      if (standBacks.some(Boolean)) offer(`Moved ${count}`, async () => standBack());
    };
    clearPicked();
    if (to === 'upNext') {
      const line = queue.map(({ id }) => id);
      const next = spot ? placeIds(line, ids, spot) : [...line.filter((id) => !ids.includes(id)), ...ids];
      const isIn = ids.every((id) => line.includes(id));
      if (next.join() === line.join()) return offerStandBacks();
      attempt(
        () => journal.saveQueue(next),
        () =>
          offer(isIn ? `Moved ${count}` : `Added ${count} to Up next`, async () => {
            standBack();
            await journal.saveQueue(line);
          }),
      );
      return;
    }
    const before = sortGames(filterGames(games, 'all'), sort, order).map(({ id }) => id);
    const next = spot && placeIds(before, ids, spot);
    const changes = some.some(({ playState }) => playState !== to);
    // Put back where they were.
    if (!changes && (!next || next.join() === before.join())) return offerStandBacks();
    attempt(async () => {
      if (next) await saveOrder(next, 'custom', !changes);
      const takeBack = changes ? await many.change(ids, { playState: to }) : null;
      const words = changes ? `${count}: ${playStates[to]}` : `Moved ${count}`;
      offer(next && sort !== 'custom' ? `${words}. Sort is Custom now` : words, async () => {
        standBack();
        if (next) await undoOrder(!takeBack);
        await takeBack?.();
      });
    });
  };
  const takeOut = ({ id, title }: Game) => {
    const line = queue.map((one) => one.id);
    attempt(
      () => journal.setQueued(id, false),
      () => offer(`Took ${title} out of Up next`, () => journal.saveQueue(line)),
    );
  };
  /** In a bookcase of some games the bin only takes one out of it, never out of the journal. */
  const leaveBookcase = ({ id, title }: Game) => {
    const put = (isIn: boolean) =>
      collectionId ? lists.toggle(collectionId, id, isIn) : journal.setStatus(id, { favorite: isIn });
    const name = collections.find((one) => one.id === collectionId)?.name;
    attempt(
      () => put(false),
      () => offer(`Took ${title} out of ${name ?? 'Favorites'}`, () => put(true)),
    );
  };
  const remove = ({ id, title }: Game) =>
    attempt(
      () => journal.remove(id),
      () => offer(`Deleted ${title}`, () => journal.restore(id)),
    );
  /** The same for the selected ones. */
  const manyToBin = (some: Game[], from: ShelfId) => {
    const ids = some.map(({ id }) => id);
    const count = countGames(some.length);
    const throwIn = (work: () => Promise<TakeBack>, words: string) => () => {
      clearPicked();
      attempt(async () => offer(words, await work()));
    };
    if (from === 'upNext')
      return {
        label: 'Take out',
        onDrop: throwIn(() => many.change(ids, { queued: false }), `Took ${count} out of Up next`),
      };
    if (isWhole)
      return {
        label: 'Delete',
        onDrop: throwIn(() => many.change(ids, { deleted: true }), `Deleted ${count}`),
      };
    const name = collections.find((one) => one.id === collectionId)?.name ?? 'Favorites';
    return {
      label: 'Take out',
      onDrop: throwIn(
        () =>
          collectionId
            ? many.collect(ids, new Map([[collectionId, false]]))
            : many.change(ids, { favorite: false }),
        `Took ${count} out of ${name}`,
      ),
    };
  };
  return {
    onDrop: drop,
    onDropMany: dropMany,
    onFlip: home.onFlip,
    matches: home.matches,
    manyToBin,
    nameFor: (some: Game[], id: string) => {
      const name = bookcases.find((one) => one.id === id)?.name;
      if (id === 'all' || id === filter || !name) return null;
      const inside = new Set(filterGames(games, id as LibraryFilter).map((game) => game.id));
      return { label: name, isIn: some.every((game) => inside.has(game.id)) };
    },
    onNamed: (some: Game[], id: string) => {
      const name = bookcases.find((one) => one.id === id)?.name ?? '';
      const list = collectionOf(id as LibraryFilter);
      const ids = some.map((game) => game.id);
      const words = some.length === 1 ? some[0].title : countGames(some.length);
      if (isPicking) clearPicked();
      attempt(async () =>
        offer(
          `Added ${words} to ${name}`,
          await (list ? many.collect(ids, new Map([[list, true]])) : many.change(ids, { favorite: true })),
        ),
      );
    },
    ...page,
    onStay,
    canPlace: (from: ShelfId, to: ShelfId) =>
      to === 'upNext' || to === from || (to !== 'all' && sort === 'custom'),
    isThere: ({ id }: Game, shelf: ShelfId) =>
      shelf === 'stand'
        ? onStand?.id === id
        : shelf === 'upNext'
          ? queue.some((game) => game.id === id)
          : shown.some((game) => game.id === id && game.playState === shelf),
    // In Up next it only leaves the line, as with the X on that page.
    toBin: (game: Game, from: ShelfId): Binning =>
      from === 'upNext'
        ? { label: 'Take out', onDrop: () => takeOut(game) }
        : from !== 'all' && !isWhole
          ? { label: 'Take out', onDrop: () => leaveBookcase(game) }
          : { label: 'Delete', onDrop: () => remove(game) },
  };
}

type AreaProps = PropsWithChildren<{
  dragger: GameDragger;
  home: Home;
  /** Changes when a game has another place. */
  order: string;
  style: ViewStyle;
}>;

/** Everything on Home that can be dragged or dropped on goes inside. */
export const HomeDragArea = ({ home, ...area }: AreaProps) => (
  <GameDragArea host={repeatable(home)} {...area} />
);
