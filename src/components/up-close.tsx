import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Moving from 'react-native-reanimated';

import { boxSize, turned } from '@/domain/bookcase';
import type { Game } from '@/domain/game';
import type { Pose } from '@/domain/shelf';
import { buzz, isStill } from '@/state/feel';
import { play } from '@/state/sounds';
import { useScreenInsets } from '@/theme/layout';

import { BoxBack } from './bookcase/back';
import { UpCloseBox, type Point } from './bookcase/moving-box';
import { useLooks } from './game-bookshelf';
import { openGame } from './game-card';
import type { GameDragger, ShelfId } from './game-drag';
import { rectOf, type Rect } from './rect';
import { useShelfTaps } from './shelf-taps';
import { useRaisedUndo } from './undo';

/** Around the box when it is up close. */
const edge = 5;
/** With the room around it. */
const openHeight = 78;
const largest = { width: 940, height: 1000 };
/** The page of the game covers this one by then. */
const pageOpens = 600;

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 });

type Out = {
  id: string;
  /** The shelf it was taken from. */
  shelf: ShelfId;
  /** On its way back: the middle of its place in the window, or false when that is out of sight. */
  home: Point | false | null;
  /** One tap so far. It leaves its place already, and a second tap would turn it there instead. */
  waits: boolean;
};

/** The shelf it is on by now, because its back can change that. */
const shelfOf = ({ shelf }: Pick<Out, 'shelf'>, { playState, queuePosition }: Game): ShelfId =>
  shelf === 'upNext' && queuePosition !== null ? 'upNext' : playState;

type Props = {
  dragger: GameDragger;
  /** Every game that can be on a shelf. */
  games: Game[] | undefined;
  /** How wide a box is on its shelf. */
  width: number;
  poseOn: (shelf: ShelfId, id: string) => Pose;
  onTurn: (shelf: ShelfId, id: string, to: Pose) => void;
  onMenu: (game: Game) => void;
};

/**
 * Taking a box off its shelf to look at its back. `tap` is for a game on a shelf, and turns it there
 * when it comes twice. It says whether the box is about to come up. `boxes` goes over the page. More than one can be out for a moment, while the last one is still on its way back.
 */
export function useUpClose({ dragger, games, onTurn, ...props }: Props) {
  const [out, setOut] = useState<Out[]>([]);
  const taps = useShelfTaps(
    () => dragger.isTouched,
    (key) => {
      const at = key.indexOf('/');
      const shelf = key.slice(0, at) as ShelfId;
      const id = key.slice(at + 1);
      onTurn(shelf, id, turned[props.poseOn(shelf, id)]);
    },
  );
  // Deleted or archived from its own menu. It must not come up again with Undo.
  if (games && out.some(({ id }) => !games.some((game) => game.id === id)))
    setOut(out.filter(({ id }) => games.some((game) => game.id === id)));
  const drop = (id: string) => setOut((now) => now.filter((one) => one.id !== id));
  /** Where one goes back to. */
  const homeOf = (one: Out): Point | false => {
    const game = games?.find(({ id }) => id === one.id);
    const rect = game && dragger.placeOf(shelfOf(one, game), one.id);
    const page = dragger.pageRect();
    if (!rect || !page) return false;
    const { x, y } = middleOf(rect);
    return x > page.x && x < page.x + page.width && y > page.y && y < page.y + page.height && { x, y };
  };
  const back = (one: Out): Out => (one.home === null ? { ...one, home: homeOf(one) } : one);
  const bring = (id: string, shelf: ShelfId, waits: boolean) =>
    setOut((now) => {
      const before = now.find((one) => one.id === id);
      // Another one that is out goes back meanwhile.
      const others = now.filter((one) => one.id !== id).map(back);
      return [...others, { id, shelf: before?.shelf ?? shelf, home: null, waits }];
    });
  const goIn = (id: string) => {
    openGame(id);
    // Not before the other page is there, or it would be seen going.
    setTimeout(() => drop(id), pageOpens);
  };
  return {
    isOpen: out.length > 0,
    putBack: () => setOut(out.map(back)),
    tap: ({ id }: Game, shelf: ShelfId): boolean => {
      const isOne = taps.tap(
        `${shelf}/${id}`,
        dragger.tapped(),
        () => bring(id, shelf, false),
        () => setOut((now) => now.filter((one) => one.id !== id || !one.waits)),
      );
      // Its back is drawn meanwhile, so it is ready when the box comes around.
      if (isOne && !isStill()) bring(id, shelf, true);
      return isOne;
    },
    /** For each shelf. */
    touches: taps.touches,
    boxes: out.map((one) => {
      const game = games?.find(({ id }) => id === one.id);
      return (
        game && (
          <UpClose
            key={one.id}
            {...props}
            dragger={dragger}
            game={game}
            out={one}
            onClose={() => setOut(out.map((other) => (other.id === one.id ? back(other) : other)))}
            onOpen={() => goIn(one.id)}
            onGone={() => drop(one.id)}
          />
        )
      );
    }),
  };
}

type OneProps = Omit<Props, 'games' | 'onTurn'> & {
  game: Game;
  out: Out;
  onClose: () => void;
  onOpen: () => void;
  onGone: () => void;
};

function UpClose({ dragger, game, out, width, poseOn, onMenu, onClose, onOpen, onGone }: OneProps) {
  const { id } = game;
  const looks = useLooks(game);
  const size = useMemo(() => boxSize(width), [width]);
  const insets = useScreenInsets();
  const window = useWindowDimensions();
  const view = useRef<ViewInstance>(null);
  const [page, setPage] = useState(() => dragger.pageRect() ?? { x: 0, y: 0, ...window });
  const shelf = shelfOf(out, game);
  const { home, waits } = out;
  const pose = poseOn(shelf, id);
  const [start] = useState(() => {
    const rect = dragger.placeOf(shelf, id);
    if (!rect) return { x: page.width / 2, y: page.height / 2 };
    const { x, y } = middleOf(rect);
    return { x: x - page.x, y: y - page.y };
  });
  useLayoutEffect(() => {
    dragger.hold(shelf, id, waits ? 'soon' : 'out');
    return () => dragger.hold(shelf, id, null);
  }, [dragger, shelf, id, waits]);
  useEffect(() => {
    if (waits) return;
    buzz('tick');
    play('lift');
    dragger.rock(shelf, start.x + page.x, null);
    // Only when it is taken out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waits]);
  const near = {
    width: Math.min(largest.width, page.width - insets.left - insets.right - edge * 2),
    height: Math.min(largest.height, page.height - insets.top - insets.bottom - edge * 2),
  };
  const land = () => {
    if (home) {
      buzz('tick');
      play('drop');
      dragger.rock(shelf, home.x, id);
    }
    onGone();
  };
  // The box leaves its shelf at once. What is on its back is a lot, and follows while the box turns.
  const [isDrawn, setIsDrawn] = useState(!waits);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setIsDrawn(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const isBack = home !== null;
  // A message with Undo stands above the large button.
  useRaisedUndo(isBack || waits ? 0 : openHeight);
  return (
    <View
      ref={view}
      testID="up-close"
      pointerEvents={isBack || waits ? 'none' : 'auto'}
      accessibilityViewIsModal={!isBack && !waits}
      accessibilityElementsHidden={waits}
      importantForAccessibility={waits ? 'no-hide-descendants' : 'auto'}
      onAccessibilityEscape={onClose}
      onLayout={() => {
        const now = rectOf(view.current);
        if (now && (now.width !== page.width || now.height !== page.height)) setPage(now);
      }}
      style={StyleSheet.absoluteFill}>
      <UpCloseBox
        looks={looks}
        size={size}
        pose={pose}
        start={start}
        waits={waits}
        page={{
          ...near,
          x: insets.left + (page.width - insets.left - insets.right - near.width) / 2,
          y: insets.top + (page.height - insets.top - insets.bottom - near.height) / 2,
        }}
        home={home && { x: home.x - page.x, y: home.y - page.y }}
        onHome={land}
        shade={(dark) => (
          <Moving.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000000' }, dark]} />
        )}>
        {isDrawn ? (
          <BoxBack
            game={game}
            colors={looks.colors}
            width={near.width}
            onClose={onClose}
            onMore={() => onMenu(game)}
            onOpen={onOpen}
          />
        ) : (
          <View style={{ flex: 1, backgroundColor: looks.colors[3] }} />
        )}
      </UpCloseBox>
    </View>
  );
}
