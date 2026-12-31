/** Holding a game up in front of the shelves: the box, its back and its case, one after another. */

import { useFocusEffect } from 'expo-router';
import {
  startTransition,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Moving, { useSharedValue } from 'react-native-reanimated';

import type { Game } from '@/domain/games/game';
import { manualOf } from '@/domain/journal/link';
import { boxMatrix, lidMatrix, roomSeen, type BoxSize } from '@/domain/shelves/bookcase';
import type { Pose } from '@/domain/shelves/shelf';
import { buzz, isMotionReduced } from '@/state/haptics';
import { useLinks } from '@/state/records';
import { play } from '@/state/sounds';
import { useConsoleJokes } from '@/state/preferences';
import { useReadCover } from '@/state/page-colors';
import { ThemeContext, useTheme } from '@/theme';
import { boxTheme } from '@/theme/box-colors';
import { useScreenInsets } from '@/theme/layout';

import { BoxBack } from '@/components/bookcase/box-back';
import { GrowingBooklet } from '@/components/bookcase/growing-booklet';
import { GameCase } from '@/components/bookcase/game-case';
import { HeldUpControls, showsSpine, type AboutBin } from '@/components/bookcase/held-box-controls';
import { PutBack } from '@/components/bookcase/put-back';
import type { PlayFrom } from '@/components/bookcase/console-play';
import type { Point } from '@/components/bookcase/moving-box';
import type { CasedBack } from '@/components/bookcase/opening-case';
import { sizeOfBox } from '@/components/bookcase/packaging';
import { atRest, restYaw, UpCloseBox, type Grip } from '@/components/bookcase/up-close-box';
import { useGuideCover } from '@/components/guides/guide-cover';
import { openGuide, writeGuide } from '@/components/guides/guide-routes';
import { useLooks } from './game-bookshelf';
import { GameAhead } from '@/components/game/preload-game';
import { openGame } from './game-card';
import type { GameDragger, ShelfId } from '@/components/library/drag/game-dragger';
import { rectOf, type Rect } from '@/components/ui/rect';
import type { Binning } from '@/components/touch/trash-bin';
import { twiceMs } from '@/components/touch/double-tap';
import { useRaisedUndo } from '@/components/ui/undo';

/** Around the box when it is up close. */
const edge = 5;
/** The buttons under a box that is held up, with the room around them. A message with Undo stands above them. */
const keysHeight = 78;
/** Its name on top and those buttons take this much of the height, and what is beside it this much of the width. */
const around = { width: 84, height: 250, top: 118, bottom: 104 };
/** How tall an open box looks from its middle, twice the longer half: its lid comes nearer and seems larger. */
function tallOpen(size: BoxSize) {
  const box = boxMatrix(size, { yaw: restYaw(1), roll: 0, lean: 0, tip: 0 });
  const { top, bottom } = roomSeen(lidMatrix(box, size, 1, true), size.width, size.height);
  return 2 * Math.max(-top, bottom);
}
/** From its front it turns around this long before its case opens. */
const turnsAroundMs = 380;
const largest = { width: 940, height: 1000 };

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 });

type Out = {
  id: string;
  /** The shelf it was taken from. */
  shelf: ShelfId;
  /** On its way back: the middle of its place in the window, or false when that is out of sight. */
  home: Point | false | null;
  view: 'front' | 'back';
  /** The tap that brought it. A second one there soon goes to its back. */
  born: { at: Point; time: number };
  /** Let go on the little back while it was carried: it comes from there, in the window. */
  from?: Point;
  /** Its back comes in from that side, or goes out to the other. */
  enters?: 1 | -1;
  leaves?: 1 | -1;
  /** Its case opens, is open behind the page of the game, or shuts again. */
  casing: 'opens' | 'away' | 'shuts' | null;
};

/** What the bin does with it, asked first. In a collection it only leaves that. */
const aboutBin = ({ title }: Game, { label, onDrop }: NonNullable<Binning>): AboutBin => ({
  label,
  ...(label === 'Delete'
    ? {
        title: `Delete ${title}?`,
        words: 'Its notes, photos and time go with it. You can undo it right after.',
      }
    : { title: `Take ${title} out?`, words: 'It stays in your library.' }),
  onConfirm: onDrop,
});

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
  /** Everything on a shelf, in order. */
  rowOn: (shelf: ShelfId) => Game[];
  onMenu: (game: Game) => void;
  /** It was turned while it was held up, and goes back to its shelf like that. */
  onTurned: (shelf: ShelfId, game: Game, pose: Pose) => void;
  /** Puts it in the console on the stand. Left out where there is none, and then its case opens instead. */
  onConsole?: (game: Game, from: PlayFrom, how: { isStraight: boolean; onTaken: () => void }) => void;
};

/**
 * Taking a box off its shelf to look at it. `tap` is for a game on a shelf: it is held up front first, and with
 * a second tap its back comes up close. `boxes` goes over the page. More than one can be out for a moment,
 * while the last one is still on its way back.
 */
export function useUpClose({ dragger, games, ...props }: Props) {
  const [out, setOut] = useState<Out[]>([]);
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
  const goes = (id: string, casing: Out['casing']) =>
    setOut((now) => now.map((one) => (one.id === id ? { ...one, casing } : one)));
  // Back from the page of the game, the case shuts, and its back is up close as before.
  useFocusEffect(
    useCallback(() => {
      setOut((now) =>
        now.some(({ casing }) => casing === 'away')
          ? now.map((one) =>
              one.casing === 'away' ? { ...one, casing: isMotionReduced() ? null : 'shuts' } : one,
            )
          : now,
      );
    }, []),
  );
  const show = (id: string, view: Out['view']) =>
    setOut((now) => now.map((one) => (one.id === id ? { ...one, view } : one)));
  const bring = (
    id: string,
    shelf: ShelfId,
    born: Out['born'],
    how: Partial<Pick<Out, 'view' | 'from' | 'enters'>> = {},
  ) =>
    setOut((now) => {
      const before = now.find((one) => one.id === id);
      // Another one that is out goes back meanwhile, or out of the way of this one.
      const others = now
        .filter((one) => one.id !== id)
        .map((one) =>
          how.enters && one.home === null ? { ...one, home: false as const, leaves: how.enters } : back(one),
        );
      return [
        ...others,
        { id, shelf: before?.shelf ?? shelf, home: null, view: 'front', born, casing: null, ...how },
      ];
    });
  /** Its page is on its way. A tap can bring it before the case is open, and then the case must not do it again. */
  const inside = useRef(new Set<string>());
  const goIn = (id: string) => {
    if (inside.current.has(id)) return;
    inside.current.add(id);
    goes(id, 'away');
    openGame(id, 'box');
  };
  return {
    isOpen: out.length > 0,
    /** Not while it already goes back, or while its case is open. */
    canClose: out.some(({ home, casing }) => home === null && !casing),
    putBack: () => setOut(out.filter(({ casing }) => !casing).map(back)),
    /** For a tap on the tab of the page it is on. A case that is opening goes on with that. */
    close: () => setOut((now) => now.map((one) => (one.casing ? one : back(one)))),
    tap: ({ id }: Game, shelf: ShelfId) => {
      const time = Date.now();
      const one = out.find((other) => other.id === id && other.home === null);
      // So quick that the shelf still got it.
      if (one && time - one.born.time < twiceMs) return show(id, 'back');
      bring(id, shelf, { at: dragger.tapped(), time });
    },
    /** Its back comes up close at once, from where the box was let go in the window. */
    flip: ({ id }: Game, shelf: ShelfId, from: Point) =>
      bring(id, shelf, { at: from, time: 0 }, { view: 'back', from }),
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
            onGoIn={
              props.onConsole &&
              ((from, isStraight) =>
                props.onConsole?.(game, from, { isStraight, onTaken: () => drop(one.id) }))
            }
            onBeside={(next, enters) => {
              const shelf = shelfOf(one, game);
              dragger.show(shelf, next);
              // The shelf has it in sight by then.
              requestAnimationFrame(() =>
                bring(next, shelf, { at: { x: 0, y: 0 }, time: 0 }, enters && { view: 'back', enters }),
              );
            }}
            onView={(view) => show(one.id, view)}
            onClose={() =>
              !one.casing && setOut(out.map((other) => (other.id === one.id ? back(other) : other)))
            }
            onOpen={() => {
              inside.current.delete(one.id);
              if (isMotionReduced()) return goIn(one.id);
              if (one.view === 'back') return goes(one.id, 'opens');
              // Its case opens from behind.
              show(one.id, 'back');
              setTimeout(
                () =>
                  setOut((now) =>
                    now.map((other) =>
                      other.id === one.id && other.home === null && other.view === 'back' && !other.casing
                        ? { ...other, casing: 'opens' }
                        : other,
                    ),
                  ),
                turnsAroundMs,
              );
            }}
            onStraight={() => {
              inside.current.delete(one.id);
              goIn(one.id);
            }}
            onOpened={() => goIn(one.id)}
            onShut={() => goes(one.id, null)}
            onGone={() => drop(one.id)}
          />
        )
      );
    }),
  };
}

type OneProps = Omit<Props, 'games' | 'onConsole'> & {
  game: Game;
  out: Out;
  onGoIn?: (from: PlayFrom, isStraight: boolean) => void;
  /** On its back the next one comes in from that side. */
  onBeside: (id: string, enters?: 1 | -1) => void;
  onView: (view: Out['view']) => void;
  onStraight: () => void;
  onClose: () => void;
  onOpen: () => void;
  onOpened: () => void;
  onShut: () => void;
  onGone: () => void;
};

/** One box while it is up close, from coming off its shelf to going back. */
function UpClose({
  dragger,
  game,
  out,
  width,
  poseOn,
  rowOn,
  onMenu,
  onGoIn,
  onTurned,
  onBeside,
  onView,
  onClose,
  onOpen,
  onStraight,
  onOpened,
  onShut,
  onGone,
}: OneProps) {
  const { id } = game;
  const looks = useLooks(game);
  // The colors of a photo are read once and kept with it.
  useReadCover(game, true);
  const theme = useTheme();
  const backTheme = useMemo(() => boxTheme(theme, looks.colors), [theme, looks.colors]);
  const size = sizeOfBox(game, width, useConsoleJokes());
  const insets = useScreenInsets();
  const window = useWindowDimensions();
  const place = useRef<ViewInstance>(null);
  const [page, setPage] = useState(() => dragger.pageRect() ?? { x: 0, y: 0, ...window });
  const shelf = shelfOf(out, game);
  const { home, view, born, casing, enters, leaves } = out;
  const cased = useSharedValue<CasedBack>(null);
  const grip = useSharedValue<Grip>(atRest);
  const [isLidUp, setIsLidUp] = useState(false);
  /** What is in it is drawn once its lid was open. */
  const [wasOpen, setWasOpen] = useState(false);
  const pose = poseOn(shelf, id);
  const isTurned = useEffectEvent(() => pose === 'cover' && view === 'front' && showsSpine(grip.get()));
  // Whichever way it goes back.
  const wasGoing = useRef(false);
  const goesBack = useEffectEvent(() => {
    if (home !== null && !wasGoing.current && !leaves && isTurned()) onTurned(shelf, game, 'spine');
    wasGoing.current = home !== null;
  });
  useEffect(() => goesBack(), [home]);
  const [start] = useState(() => {
    if (out.from) return { x: out.from.x - page.x, y: out.from.y - page.y };
    const rect = dragger.placeOf(shelf, id);
    if (!rect) return { x: page.width / 2, y: page.height / 2 };
    const { x, y } = middleOf(rect);
    return { x: x - page.x, y: y - page.y };
  });
  useLayoutEffect(() => {
    dragger.hold(shelf, id, true);
    return () => dragger.hold(shelf, id, false);
  }, [dragger, shelf, id]);
  useEffect(() => {
    buzz('tick');
    play('lift');
    dragger.rock(shelf, start.x + page.x, null);
    // Only when it is taken out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
  // The box leaves its shelf at once. What is on its back is a lot, and follows a moment later.
  const [isDrawn, setIsDrawn] = useState(enters !== undefined);
  useEffect(() => {
    // Not in the way of its first moves, and soon enough for a second tap.
    const timer = setTimeout(
      () => startTransition(() => setIsDrawn(true)),
      view === 'back' ? 0 : twiceMs / 2,
    );
    return () => clearTimeout(timer);
  }, [view]);
  const isGoing = home !== null;
  const isFront = view === 'front' && !isGoing;
  useRaisedUndo(isFront ? keysHeight : 0);
  const [x, y] = [
    insets.left + (page.width - insets.left - insets.right - near.width) / 2,
    insets.top + (page.height - insets.top - insets.bottom - near.height) / 2,
  ];
  const held = Math.max(
    1.2,
    Math.min((near.height - around.height) / size.height, (near.width - around.width) / (size.width * 1.16)),
  );
  const heldUp = {
    middle: { x: x + near.width / 2, y: y + (around.top + near.height - around.bottom) / 2 },
    size: held,
    // With room for the lid beside it.
    openSize: Math.min(
      held,
      (near.width - 30) / (size.width * 1.95),
      (near.height - around.top - around.bottom) / tallOpen(size),
    ),
  };
  const row = isGoing ? [] : rowOn(shelf);
  const spot = row.findIndex((one) => one.id === id);
  const [before, after] = [row[spot - 1], row[spot + 1]];
  const binning = isFront ? dragger.toBin(game, shelf) : null;
  const bin = binning && aboutBin(game, binning);
  /** Where its front is while it is held up, in the window. */
  const heldRect = (): PlayFrom => {
    const by = isLidUp ? heldUp.openSize : heldUp.size;
    const [wide, high] = [size.width * by, size.height * by];
    return {
      isOpen: isLidUp,
      rect: {
        x: page.x + heldUp.middle.x - wide / 2,
        y: page.y + heldUp.middle.y - high / 2,
        width: wide,
        height: high,
      },
    };
  };
  // The booklet in the lid: the game's manual, which opens where the player stopped.
  const manual = manualOf(useLinks(id) ?? []);
  const cover = useGuideCover(wasOpen ? manual : undefined);
  const [booklet, setBooklet] = useState<{ from: Rect; goesBack: boolean } | null>(null);
  // Back from reading, it goes into the lid again.
  useFocusEffect(useCallback(() => setBooklet((now) => now && { ...now, goesBack: true }), []));
  const takeBooklet = (from: Rect) => {
    if (!manual) return writeGuide({ id, kind: 'manual' });
    if (isMotionReduced()) return openGuide(id, manual.id, 'box');
    play('page');
    setBooklet({ from, goesBack: false });
  };
  const turning = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Put back or turned again meanwhile, it isn't played any more.
  useEffect(() => {
    if (isGoing || view === 'back') clearTimeout(turning.current);
  }, [isGoing, view]);
  useEffect(() => () => clearTimeout(turning.current), []);
  /** From its back it turns around first, on the way to the console. */
  const goInFromBack = () => {
    if (!onGoIn) return onOpen();
    const from = heldRect();
    if (isMotionReduced()) return onGoIn(from, false);
    onView('front');
    turning.current = setTimeout(() => onGoIn(from, false), turnsAroundMs);
  };
  /** The disc or cartridge is in the player's hand. */
  const [isEmpty, setIsEmpty] = useState(false);
  /** Whatever its lid and the finger did, it goes back shut. */
  const letGo = () => {
    grip.set(atRest);
    setIsLidUp(false);
  };
  return (
    <View
      ref={place}
      testID="up-close"
      pointerEvents={isGoing ? 'none' : 'auto'}
      // Nothing behind the case can be tapped. While it opens, a tap goes straight to the page.
      onStartShouldSetResponderCapture={() => casing !== null}
      onResponderRelease={() => casing === 'opens' && onOpened()}
      accessibilityViewIsModal={!isGoing}
      onAccessibilityEscape={onClose}
      onLayout={() => {
        const now = rectOf(place.current);
        if (now && (now.width !== page.width || now.height !== page.height)) setPage(now);
      }}
      style={StyleSheet.absoluteFill}>
      {isDrawn && !isGoing && <GameAhead id={id} />}
      <UpCloseBox
        looks={looks}
        size={size}
        pose={pose}
        start={start}
        zoom={Math.min(4, Math.max(1, Math.ceil(held)))}
        view={view}
        grip={grip}
        heldUp={heldUp}
        hasInside={wasOpen}
        isEmpty={isEmpty}
        enters={enters}
        leaves={leaves}
        manual={manual ? { cover } : null}
        page={{ ...near, x, y }}
        cased={cased}
        behind={
          casing && (
            <GameCase
              game={game}
              looks={looks}
              near={near}
              page={page}
              shift={{ x: page.width / 2 - x - near.width / 2, y: page.height / 2 - y - near.height / 2 }}
              goal={casing === 'shuts' ? 'shuts' : 'opens'}
              back={cased}
              onOpened={onOpened}
              onShut={onShut}
            />
          )
        }
        home={home && { x: home.x - page.x, y: home.y - page.y }}
        onHome={land}
        shade={(dark) => (
          <Moving.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: '#000000' }, dark]}
          />
        )}>
        {isDrawn ? (
          <ThemeContext value={backTheme}>
            <BoxBack
              game={game}
              colors={looks.colors}
              joke={looks.joke}
              width={near.width}
              grip={grip}
              hasBefore={before !== undefined}
              hasAfter={after !== undefined}
              onBeside={(way) => {
                const next = way === 1 ? after : before;
                if (next) onBeside(next.id, way);
              }}
              onClose={onClose}
              onMore={() => onMenu(game)}
              onTurn={() => onView('front')}
              onOpen={goInFromBack}
            />
          </ThemeContext>
        ) : (
          <View style={{ flex: 1, backgroundColor: looks.colors[3] }} />
        )}
      </UpCloseBox>
      {isFront && bin && !casing && (
        <HeldUpControls
          game={game}
          size={size}
          heldUp={heldUp}
          grip={grip}
          isOpen={isLidUp}
          setIsOpen={(isOpen) => {
            setIsLidUp(isOpen);
            if (isOpen) setWasOpen(true);
          }}
          born={{ at: { x: born.at.x - page.x, y: born.at.y - page.y }, time: born.time }}
          room={{ ...near, x, y }}
          bin={{
            ...bin,
            onConfirm: () => {
              onClose();
              bin.onConfirm();
            },
          }}
          onBefore={before && (() => onBeside(before.id))}
          onAfter={after && (() => onBeside(after.id))}
          onPlay={() => {
            if (onGoIn) return onGoIn(heldRect(), false);
            letGo();
            onOpen();
          }}
          onStraight={() => {
            if (onGoIn) return onGoIn(heldRect(), true);
            letGo();
            onStraight();
          }}
          onBack={() => {
            letGo();
            onView('back');
          }}
          onBooklet={takeBooklet}
          hasManual={manual !== undefined}
          looks={looks}
          onOut={setIsEmpty}
          onClose={onClose}
        />
      )}
      {!isGoing && !casing && <PutBack onPress={onClose} />}
      {booklet && (
        <GrowingBooklet
          from={booklet.from}
          page={page}
          goesBack={booklet.goesBack}
          onOut={() => manual && openGuide(id, manual.id, 'box')}
          onBack={() => setBooklet(null)}>
          {cover ? (
            <Image source={{ uri: cover }} resizeMode="contain" style={StyleSheet.absoluteFill} />
          ) : (
            looks.picture
          )}
        </GrowingBooklet>
      )}
    </View>
  );
}
