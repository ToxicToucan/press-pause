/** The parts of a page that take part in dragging games: the area, each spot and each place to drop. */

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { StyleSheet, View, type ViewInstance, type ViewStyle } from 'react-native';

import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import type { DropSpot } from '@/domain/basics/boxes';
import type { Game } from '@/domain/games/game';
import { heavyBorder, useStyles, type Theme } from '@/theme';
import { SlideAside } from '@/components/touch/motion';
import { TrashBin } from '@/components/touch/trash-bin';
import { useBeforeUndo } from '@/components/ui/undo';

import {
  type DropPlace,
  type ShelfId,
  type HeldLooks,
  type ShelfPlanner,
  type Host,
  GameDragger,
} from './game-dragger';
import { Ghosts, Travelers } from './held-games';

const DraggerContext = createContext<GameDragger | null>(null);

/** Everything on the page that can be dragged or dropped on goes inside. `host` says what happens. */
export function GameDragArea({
  dragger,
  host,
  order,
  style,
  children,
}: PropsWithChildren<{
  dragger: GameDragger;
  host: Host;
  /** Changes when a game has another place. */
  order: string;
  style: ViewStyle;
}>) {
  useEffect(() => dragger.serve(host));
  useEffect(() => dragger.leave, [dragger]);
  useBeforeUndo(dragger.remember);
  // Before it is drawn, or the others would jump back first.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => dragger.settle(host.isThere), [dragger, order]);
  const [page, setPage] = useState<ViewInstance | null>(null);
  useLayoutEffect(() => dragger.standOn(page), [dragger, page]);
  return (
    <DraggerContext value={dragger}>
      <View
        ref={setPage}
        collapsable={false}
        // Another finger moves the shelves while a game is carried, and a tap of it turns the game.
        onTouchStart={dragger.otherDown}
        onTouchMove={dragger.otherMoved}
        onTouchEnd={dragger.otherLeft}
        onTouchCancel={dragger.otherLeft}
        style={style}>
        {children}
        <Ghosts dragger={dragger} page={page} />
        <Travelers dragger={dragger} page={page} />
        <TrashBin bin={dragger.bin} />
      </View>
    </DraggerContext>
  );
}

export const useGameDragger = () => useState(() => new GameDragger())[0];

/** Whether a game is held, and whether it is on its way. */
export function useDragging(dragger: GameDragger) {
  const isHeld = useSyncExternalStore(dragger.subscribe, () => dragger.get().held !== null);
  const isMoving = useSyncExternalStore(dragger.subscribe, () => dragger.get().isMoving);
  return { isHeld, isMoving };
}

type SpotProps = {
  game: Game;
  shelf: ShelfId;
  /** All games there, in order, for moving one with VoiceOver. */
  among: Game[];
  style?: ViewStyle;
  /** How it looks in the hand, for a game in the bookcase. */
  box?: HeldLooks;
  /** For a selected game: everything that comes along, as soon as the finger moves. */
  selected?: Game[];
  /** A hold that was only a slow tap. */
  onBrief?: () => void;
  /** After holding a box and letting go without moving it. */
  onRest?: () => void;
  /** For the chosen game: a finger that swipes over it turns it one step on, or back. */
  onSwipe?: (steps: 1 | -1) => void;
  /** `wasDrag` says that the touch which just ended moved it, so it was no tap. */
  children: (
    hold: () => void,
    moves: { label: string; onPress: () => void }[],
    wasDrag: () => boolean,
  ) => ReactNode;
};

/** The place of one game on a shelf. */
export function GameSpot({
  game,
  shelf,
  among,
  style,
  box,
  selected,
  onBrief,
  onRest,
  onSwipe,
  children,
}: SpotProps) {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('GameSpot needs a GameDragArea around it');
  const { id } = game;
  const styles = useStyles(makeStyles);
  const isHeld = useSyncExternalStore(dragger.subscribe, () => {
    const { held } = dragger.get();
    return held?.game.id === id && held.from === shelf;
  });
  // A box from the bookcase is only in the hand, or on its way to its place.
  const isAway = useSyncExternalStore(dragger.subscribe, () => {
    if (dragger.isNear(shelf, id)) return true;
    const { held, flight, trips } = dragger.get();
    if (trips.some((trip) => trip.id === id && trip.shelf === shelf)) return true;
    const one = held?.box && held.all.find(({ game: mate }) => mate.id === id);
    if (!one) return false;
    return flight ? flight.shelf === shelf || (flight.waits && one.from === shelf) : one.from === shelf;
  });
  const isMoving = useSyncExternalStore(dragger.subscribe, () => dragger.get().isMoving);
  const by = useSyncExternalStore(dragger.subscribe, () => dragger.get().room[`${shelf}/${id}`]);
  // The others close up, so it can't be seen in its old place as well.
  const isGone = useSyncExternalStore(dragger.subscribe, () => {
    const { over } = dragger.get();
    return isHeld && over !== null && (over.shelf !== shelf || over.spot !== null);
  });
  const view = useCallback(
    (next: ViewInstance | null) => dragger.addCard(shelf, id, next),
    [dragger, shelf, id],
  );
  // Known before the area around it asks which shelf it is on now.
  useLayoutEffect(() => {
    if (!box) return;
    const key = `${shelf}/${id}`;
    dragger.addBox(key, { game, from: shelf, box });
    return () => dragger.addBox(key, null);
  }, [dragger, shelf, id, game, box]);
  useEffect(() => () => dragger.leftPage(shelf, id), [dragger, shelf, id]);
  /** Another finger can come down on another game while one is carried. Only the first one counts. */
  const isMine = () => {
    const { held } = dragger.get();
    return !held || (held.game.id === id && held.from === shelf);
  };
  const at = among.findIndex((one) => one.id === id);
  const beside = (label: string, next: Game | undefined, where: DropSpot['side']) =>
    next
      ? [
          {
            label,
            onPress: () => dragger.drop({ game, from: shelf, to: shelf, spot: { id: next.id, side: where } }),
          },
        ]
      : [];
  const touches = useTouchOrMouse({
    onTouchStart: (event) => {
      if (!isMine()) return;
      dragger.touch(event, { shelf, id });
      if (selected) dragger.still(shelf, true);
      if (onSwipe) dragger.stillShelf(shelf, true);
    },
    onTouchMove: (event) => {
      if (!isMine()) return;
      if (selected && dragger.begins(event)) dragger.lift(game, shelf, box, { among: selected, pops: false });
      const steps = onSwipe ? dragger.swiped(event) : 0;
      if (steps) onSwipe?.(steps);
      dragger.move(event);
    },
    onTouchEnd: (event) => {
      // Another finger can come down on the place that the held one left.
      if (!isMine() || dragger.isStillDown(event)) return;
      if (selected) dragger.still(shelf, false);
      if (onSwipe) dragger.stillShelf(shelf, false);
      dragger.release();
    },
    onTouchCancel: () => {
      if (!isMine()) return;
      if (selected) dragger.still(shelf, false);
      if (onSwipe) dragger.stillShelf(shelf, false);
      dragger.stop();
    },
  });
  return (
    <View
      ref={view}
      collapsable={false}
      {...touches}
      style={[style, isHeld && !box && styles.held, (isGone || isAway) && styles.gone]}>
      <SlideAside isOn={isMoving} by={by}>
        {children(
          () => {
            const pickUp = () => dragger.lift(game, shelf, box, { among: selected, onBrief, onRest });
            if (box) dragger.whenStill(pickUp, onBrief);
            else pickUp();
          },
          [
            ...beside('Move earlier', among[at - 1], 'before'),
            ...beside('Move later', among[at + 1], 'after'),
          ],
          () => dragger.wasDrag,
        )}
      </SlideAside>
    </View>
  );
}

/** A part of a shelf that a game can be dropped on. */
export function DropArea({
  shelf,
  part,
  isPlain,
  children,
}: PropsWithChildren<{
  shelf: ShelfId;
  part: 'head' | 'row';
  /** Its games make room, which says enough. */
  isPlain?: boolean;
}>) {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('DropArea needs a GameDragArea around it');
  const styles = useStyles(makeStyles);
  // The other shelves light up. In its own only the place matters.
  const isOver = useSyncExternalStore(dragger.subscribe, () => {
    const { held, over } = dragger.get();
    return over?.shelf === shelf && held?.from !== shelf;
  });
  const view = useCallback(
    (next: ViewInstance | null) => dragger.addArea(shelf, part, next),
    [dragger, shelf, part],
  );
  return (
    <View ref={view} collapsable={false}>
      {children}
      {isOver && !isPlain && (
        <View
          testID="drop-shelf"
          pointerEvents="none"
          style={[styles.over, part === 'head' ? styles.overHead : styles.overRow]}
        />
      )}
    </View>
  );
}

/** The name of a bookcase, which a game can be dropped on. `light` is over it while it is under the finger. */
export function useNameDrop(id: string) {
  const dragger = use(DraggerContext);
  const place = useCallback((next: ViewInstance | null) => dragger?.addName(id, next), [dragger, id]);
  const isOver = useSyncExternalStore(
    dragger?.subscribe ?? (() => () => undefined),
    () => dragger?.get().named?.id === id,
  );
  return { place, isOver };
}

/** One of the two spots under those names, while a game is carried. */
export function useDropSpot(name: DropPlace) {
  const dragger = use(DraggerContext);
  const place = useCallback((next: ViewInstance | null) => dragger?.addSpot(name, next), [dragger, name]);
  const isOver = useSyncExternalStore(
    dragger?.subscribe ?? (() => () => undefined),
    () => dragger?.get().spot === name,
  );
  return { place, isOver };
}

/** Lets the row of names slide while a game is held at one of its ends. */
export function useNamesSlide(view: () => ViewInstance | null, slide: (distance: number) => boolean) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addNamesRow({ view, slide });
    return () => dragger?.addNamesRow(null);
  });
}

/** Lets a shelf that scrolls sideways do so while a game is held near its end. */
export function useShelfScroll(shelf: ShelfId, scrollBy: (distance: number) => void) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addShelf(shelf, scrollBy);
    return () => dragger?.addShelf(shelf, null);
  });
  return useSyncExternalStore(
    dragger?.subscribe ?? (() => () => undefined),
    () => dragger?.get().held !== null && dragger !== null,
  );
}

/** For a shelf of the bookcase, which plans where its games go. */
export function useShelfPlanner(shelf: ShelfId, planner: ShelfPlanner) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addPlanner(shelf, planner);
    return () => dragger?.addPlanner(shelf, null);
  });
  /** Whether a dropped game is about to show in its new place. Then nothing slides there by itself. */
  return () => dragger?.get().isLanding ?? false;
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    held: { opacity: 0.3 },
    // Still there for a quick second tap: iOS passes over what can't be seen at all.
    gone: { opacity: 0.02 },
    over: { ...StyleSheet.absoluteFill, borderColor: colors.onBackground, borderWidth: heavyBorder },
    // Together they are one frame around the shelf.
    overHead: { left: 4, right: 4, borderBottomWidth: 0 },
    overRow: { left: 4, right: 4, borderTopWidth: 0 },
  });
