/** One shelf of the bookcase, with its games in it. How a box looks is in src/components/bookcase. */

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Svg from 'react-native-svg';

import {
  boxSize,
  groupInSections,
  leanDegrees,
  planDrop,
  planLeave,
  roomOf,
  stepPose,
  toSlots,
  withoutSections,
  type BoxSize,
  type Slot,
} from '@/domain/shelves/bookcase';
import { genres, type Game } from '@/domain/games/game';
import { photoIdOf } from '@/domain/pictures/picture';
import { boxKinds, highestBox } from '@/domain/shelves/box-kinds';
import { shortPlatform } from '@/domain/games/platform';
import type { Pose } from '@/domain/shelves/shelf';
import { isMotionReduced } from '@/state/haptics';
import { isRightClick } from '@/state/mouse';
import { useConsoleJokes, useShelfGlow } from '@/state/preferences';
import { usePhoto } from '@/state/pictures/photos';
import { useToday } from '@/state/today';
import { useTheme } from '@/theme';
import { boxColors } from '@/theme/box-colors';
import { AppText } from '@/components/ui/app-text';
import { Board, boardFront, Divider, underBox, useWood } from '@/components/bookcase/shelf-boards';
import { RestingBox, type BoxLooks } from '@/components/bookcase/box';
import { frontOf } from '@/components/bookcase/front-layouts';
import { packagingOf, sizeOfBox } from '@/components/bookcase/packaging';
import { boxGrowsBy, PeekingBox, TurningBox } from '@/components/bookcase/moving-box';
import { Streak, useTurnHint } from '@/components/bookcase/turn-hint';
import { useBoxZoom } from '@/components/bookcase/zoom';
import { Dust, LeaningBox, SlidingSpot, type Leaning } from '@/components/bookcase/slot-moves';
import { CoverScene } from '@/components/pictures/cover';
import { coverFor } from '@/components/pictures/cover-art';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { CroppedPhoto } from '@/components/pictures/cropped-photo';
import { boxHoldMs, useGrowWhilePressed, useAnimatedNumber } from '@/components/touch/motion';
import { GameSpot, useShelfPlanner, useShelfScroll } from '@/components/library/drag/drag-area';
import type { HeldLooks, ShelfId } from '@/components/library/drag/game-dragger';
import { rectOf } from '@/components/ui/rect';
import { SlidingText } from '@/components/ui/sliding-text';
import { useSteadyScroll } from '@/components/page/scroll-position';

import { actionsFor, describeGame, openGame } from './game-card';
import { CornerCheck, useChosen, useSelecting } from './selecting';
import { CoverRating, useSayRating } from './stars';

const headroom = 12;
const partOf = ({ genre }: Game) => (genre ? genres[genre] : undefined);

/** The pixel art or the photo of a game, as wide as its box. */
function Picture({ game }: { game: Game }) {
  // Up close it is seen large. The small one is there at once, and the other follows.
  const isLarge = useBoxZoom() > 1;
  const small = usePhoto(game.cover, 'small');
  const photo = usePhoto(isLarge ? game.cover : null) ?? small;
  if (photo === undefined) return null;
  return (
    <View style={{ width: '100%', aspectRatio: coverWidth / coverHeight }}>
      {photo ? (
        <CroppedPhoto photo={photo} canFit />
      ) : (
        <Svg
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid slice"
          viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
          <CoverScene game={game} />
        </Svg>
      )}
    </View>
  );
}

/** The player's own picture on the back. Until it is there, the title shows. */
function SpinePicture({ code }: { code: string }) {
  const isLarge = useBoxZoom() > 1;
  const small = usePhoto(code, 'small');
  const photo = usePhoto(isLarge ? code : null) ?? small;
  return photo ? <CroppedPhoto photo={photo} /> : null;
}

/** What the bookcase has to know about a game. */
export function useLooks(game: Game): BoxLooks {
  const { covers, status, colors, dark } = useTheme();
  const glows = useShelfGlow();
  const jokes = useConsoleJokes();
  const state = glows && game.playState !== 'notStarted' ? status[game.playState].fill : undefined;
  return useMemo(() => {
    const packaging = packagingOf(game, jokes);
    const boxed = boxColors(
      photoIdOf(game.cover) ? game.coverColors : null,
      covers[coverFor(game).palette],
      dark,
    );
    // Plastic has the color of the console's cases, or of the cover.
    const plastic =
      boxKinds[packaging.kind].made === 'plastic'
        ? (frontOf(packaging.joke)?.shell ?? boxed[1])
        : colors.line;
    return {
      id: game.id,
      title: game.title,
      ...packaging,
      facts: [
        game.platform ? shortPlatform(game.platform) : jokes ? 'PP' : null,
        game.releaseYear ? String(game.releaseYear) : null,
      ],
      colors: boxed,
      rim: state ?? plastic,
      glow: state && `${state}8c`,
      picture: <Picture game={game} />,
      spine: photoIdOf(game.spine) && <SpinePicture code={game.spine!} />,
      foot: game.rating && <CoverRating rating={game.rating} />,
    };
  }, [game, covers, colors, dark, state, jokes]);
}

/** A box as it stands in the bookcase, only to look at. */
export function ShelfPicture({ game, pose, width }: { game: Game; pose: Pose; width: number }) {
  const looks = useLooks(game);
  const size = sizeOfBox(game, width, useConsoleJokes());
  const { wide, tall } = roomOf(size, pose);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      pointerEvents="none"
      style={{ width: wide, height: tall }}>
      <View style={[styles.middle, { left: wide / 2, top: tall / 2 }]}>
        <RestingBox looks={looks} size={size} pose={pose} />
      </View>
    </View>
  );
}

type BoxProps = {
  game: Game;
  shelf: ShelfId;
  among: Game[];
  size: BoxSize;
  pose: Pose;
  /** Lies beside the stack before it. */
  isApart: boolean;
  /** How it stood when it was last drawn, also in another place on the shelf. */
  before: Pose;
  covered: boolean;
  /** Lies on another one, and not on the board. */
  isUpper: boolean;
  hasName: boolean;
  leaning: Leaning;
  /** The real one is on the stand, and this is see-through. */
  isCopy?: boolean;
  /** The one on the stand can't be turned. */
  onTurn?: (id: string, to: Pose) => void;
  /** Its box comes up close. */
  onTap: (game: Game, shelf: ShelfId) => void;
  onMenu: (game: Game) => void;
};

/**
 * One game in the bookcase. A tap brings its box up close, and holding picks it up. Held and let go, it is the chosen one, and a swipe over it turns it. While games are being selected a tap ticks it, and a ticked one is dragged without holding it.
 */
export const ShelvedGame = memo(function ShelvedGame({
  game,
  shelf,
  among,
  size,
  pose,
  isApart,
  before,
  covered,
  isUpper,
  hasName,
  leaning,
  isCopy,
  onTurn,
  onTap,
  onMenu,
}: BoxProps) {
  const now = useToday();
  const looks = useLooks(game);
  const wood = useWood();
  const say = useSayRating();
  /** The last pose it came to rest in. While that isn't `pose`, it turns. */
  const [rest, setRest] = useState(before);
  const { size: grown, grow, shrink } = useGrowWhilePressed(boxGrowsBy);
  const selecting = useSelecting(game.id);
  const { chosen, choose, hint } = useChosen();
  const isChosen = chosen?.id === game.id && chosen.shelf === shelf;
  const { wide, tall } = roomOf(size, pose);
  const turn = onTurn && ((steps: number) => onTurn(game.id, stepPose(pose, steps)));
  const canSwipe = isChosen && !selecting && turn;
  const isPeeking = useTurnHint(canSwipe && rest === pose ? hint : undefined);
  const tap = () => {
    if (chosen) choose(null);
    onTap(game, shelf);
  };
  const box = useMemo<HeldLooks>(() => ({ looks, size, pose, apart: isApart }), [looks, size, pose, isApart]);
  const shown = selecting?.isPicked || isChosen ? { ...looks, isLit: true } : looks;
  return (
    <GameSpot
      game={game}
      shelf={shelf}
      among={among}
      box={box}
      selected={selecting?.together}
      // A slow tap is still a tap.
      onBrief={selecting ? selecting.props.onPress : tap}
      onSwipe={
        canSwipe
          ? (steps) => {
              hint?.onSwiped();
              turn(steps);
            }
          : undefined
      }
      onRest={selecting || !turn ? undefined : () => choose({ shelf, id: game.id })}
      style={{ width: wide, height: tall }}>
      {(hold, moves, wasDrag) => (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[game.title, describeGame(game, now), game.rating && say(game.rating)]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint={selecting ? undefined : 'Holds up its box, to play it or read its back'}
            {...actionsFor({
              onMenu: () => onMenu(game),
              onHold: hold,
              moves: [
                { label: 'Open', onPress: () => openGame(game.id) },
                ...moves,
                ...(turn ? [{ label: 'Turn', onPress: () => turn(1) }] : []),
              ],
            })}
            accessibilityState={isChosen ? { selected: true } : undefined}
            {...selecting?.props}
            onPress={() => {
              if (wasDrag()) return;
              if (selecting) selecting.props.onPress();
              else tap();
            }}
            onPressIn={grow}
            onPressOut={shrink}
            // A right click opens the menu, as it does everywhere on a PC.
            onLongPress={() => (isRightClick() && !selecting ? onMenu(game) : hold())}
            delayLongPress={boxHoldMs}
            // The name on the board belongs to it too.
            hitSlop={covered || pose === 'lying' ? undefined : { top: 6, bottom: underBox }}
            style={{ width: wide, height: tall }}>
            {({ pressed }) => (
              <>
                {(pose !== 'lying' || !isUpper) && (
                  <View
                    pointerEvents="none"
                    style={[styles.shadow, { width: wide - 2, backgroundColor: wood.edge }]}
                  />
                )}
                <LeaningBox {...leaning} width={wide} height={tall}>
                  <Animated.View
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    aria-hidden
                    style={[
                      styles.middle,
                      isCopy && styles.copy,
                      { left: wide / 2, top: tall / 2, transform: [{ scale: grown }] },
                    ]}>
                    {isPeeking ? (
                      <PeekingBox looks={shown} size={size} pose={pose} />
                    ) : rest === pose || isMotionReduced() ? (
                      <RestingBox looks={shown} size={size} pose={pose} covered={covered} />
                    ) : (
                      <TurningBox
                        key={pose}
                        looks={shown}
                        size={size}
                        from={rest}
                        to={pose}
                        onDone={() => setRest(pose)}
                      />
                    )}
                  </Animated.View>
                </LeaningBox>
                {selecting && <CornerCheck checked={selecting.isPicked} />}
                {pose === 'cover' && hasName && (
                  <View
                    style={[
                      styles.name,
                      { width: wide + 14, borderColor: wood.edge, backgroundColor: wood.paper },
                    ]}>
                    <SlidingText
                      variant="small"
                      maxFontSizeMultiplier={1.15}
                      touched={pressed}
                      textStyle={{ color: wood.ink }}>
                      {game.title}
                    </SlidingText>
                  </View>
                )}
              </>
            )}
          </Pressable>
          {isPeeking && <Streak wide={wide} tall={tall} isBack={pose === 'spine'} />}
        </>
      )}
    </GameSpot>
  );
});

type Props = {
  id: ShelfId;
  games: Game[];
  coverWidth: number;
  sides: { paddingLeft: number; paddingRight: number };
  /** Genres get dividers between them. */
  divided: boolean;
  hasNames: boolean;
  poseOf: (id: string) => Pose;
  /** The game that is on the stand. Here is only a see-through copy of it. */
  copyOf?: string;
  /** Which lying ones start a stack of their own. */
  isApart: (id: string) => boolean;
  onTurn: (ids: string[], to: Pose) => void;
  /** Its box comes up close. */
  onTap: (game: Game, shelf: ShelfId) => void;
  onMenu: (game: Game) => void;
  /** At the end of a shelf that is longer than the screen. */
  onSeeAll?: { label: string; about: string; onPress: () => void };
  /** How far along shelves were, kept while another bookcase is open, and the name of this one in it. */
  along: Map<string, number>;
  alongKey: string;
};

/** One shelf of the bookcase. It scrolls sideways, while its board stays where it is. */
export function GameBookshelf({
  id: shelf,
  games,
  coverWidth: width,
  sides,
  divided,
  hasNames,
  poseOf,
  copyOf,
  isApart,
  onTurn,
  onTap,
  onMenu,
  onSeeAll,
  along,
  alongKey,
}: Props) {
  const size = useMemo(() => boxSize(width), [width]);
  const jokes = useConsoleJokes();
  const window = useWindowDimensions();
  const wood = useWood();
  const list = useRef<FlatList<Slot>>(null);
  const row = useRef<ViewInstance>(null);
  const scrolled = useSteadyScroll('x');
  const goTo = useRef(along.get(alongKey) ?? 0);
  const isHolding = useShelfScroll(shelf, (distance) =>
    list.current?.scrollToOffset({ offset: scrolled.by(distance), animated: false }),
  );
  const shelved = useMemo(
    () =>
      games.map((game) => ({
        id: game.id,
        pose: poseOf(game.id),
        part: partOf(game),
        apart: isApart(game.id),
        size: sizeOfBox(game, width, jokes),
      })),
    [games, poseOf, isApart, width, jokes],
  );
  const { slots, end } = useMemo(
    () => toSlots(divided ? groupInSections(shelved) : withoutSections(shelved), size),
    [shelved, divided, size],
  );
  const byId = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  /** How each one stood before, so it can turn from there, also when it lands on another stack. */
  const [stood] = useState(() => new Map<string, Pose>());
  useEffect(() => {
    for (const { id, pose } of shelved) stood.set(id, pose);
  }, [shelved, stood]);

  // As high for every shelf, whatever stands on it.
  const height = headroom + highestBox(width) + underBox;
  const rock = useAnimatedNumber(0);
  const squash = useAnimatedNumber(0);
  /** Where something landed or was taken, so that the others lean away from it or after it. */
  const [knock, setKnock] = useState<{
    x: number;
    /** The same from the left of the shelf, for the dust. */
    left: number;
    /** What landed. */
    id: string | null;
    count: number;
    force: number;
  }>({ x: 0, left: 0, id: null, count: 0, force: 1 });
  const rockAt = (x: number, id: string | null, velocity: number, force = 1) => {
    if (isMotionReduced()) return;
    const along = x - (rectOf(row.current)?.x ?? 0) - sides.paddingLeft + scrolled.current;
    setKnock(({ count }) => ({
      x: along,
      id,
      force,
      count: count + 1,
      left: x - (rectOf(row.current)?.x ?? 0),
    }));
    // One that still moves goes on from there.
    Animated.spring(rock, {
      toValue: 0,
      velocity: velocity * force,
      stiffness: 230,
      damping: 9,
      mass: 1,
      useNativeDriver: true,
    }).start();
  };
  const planningFor = (held: Game[], poseFor: (game: Game, at: number) => Pose) => ({
    items: shelved,
    held: held.map((game, at) => ({
      id: game.id,
      pose: poseFor(game, at),
      part: partOf(game),
      size: sizeOfBox(game, width, jokes),
    })),
    size,
    divided,
  });
  const isLanding = useShelfPlanner(shelf, {
    plan: (held, heldPoses, at) => {
      const from = rectOf(row.current)?.x ?? 0;
      const x = at.x - from - sides.paddingLeft + scrolled.current;
      return planDrop(
        planningFor(held, (_, index) => heldPoses[index] ?? 'cover'),
        x,
      );
    },
    leave: (ids) => {
      const held = ids.flatMap((id) => byId.get(id) ?? []);
      return held.length > 0 ? planLeave(planningFor(held, ({ id }) => poseOf(id))) : {};
    },
    poseOf,
    show: (id) => {
      const slot = slots.find(({ ids }) => ids.includes(id));
      if (!slot) return;
      const wide = rectOf(row.current)?.width ?? window.width;
      const middle = sides.paddingLeft + slot.at + (slot.wide - wide) / 2;
      list.current?.scrollToOffset({ offset: scrolled.by(middle - scrolled.current), animated: false });
    },
    still: (on) => list.current?.setNativeProps?.({ scrollEnabled: !on }),
    spotOf: (seat, pose, own) => {
      const rect = rectOf(row.current);
      return (
        rect && {
          x: rect.x + sides.paddingLeft + seat.x - scrolled.current,
          y: rect.y + rect.height - underBox - seat.up - roomOf(own ?? size, pose).tall / 2,
        }
      );
    },
    besides: ({ id, side }, held) => {
      const row = slots.flatMap(({ ids }) => ids).filter((one) => one !== held);
      const at = row.indexOf(id) + (side === 'before' ? 0 : 1);
      const poseAt = (index: number) => (row[index] === undefined ? null : poseOf(row[index]));
      return row.includes(id) ? [poseAt(at - 1), poseAt(at)] : [null, null];
    },
    onLift: (x) => rockAt(x, null, -60),
    onLand: (x, id, force) => {
      rockAt(x, id, 90, force);
      if (isMotionReduced()) return;
      squash.setValue(0.07 * force);
      Animated.spring(squash, {
        toValue: 0,
        stiffness: 420,
        damping: 13,
        mass: 1,
        useNativeDriver: true,
      }).start();
    },
  });
  const turnOne = (id: string, to: Pose) => onTurn([id], to);
  const inSight = Math.max(4, slots.filter(({ at }) => at < window.width).length);
  const isLonger = end > window.width - sides.paddingLeft - sides.paddingRight + 20;
  return (
    <Board shelf={shelf === 'all' || shelf === 'stand' ? undefined : shelf}>
      <View ref={row} collapsable={false} style={{ height }}>
        <FlatList
          ref={list}
          horizontal
          scrollEnabled={!isHolding}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            scrolled.seen(nativeEvent);
            along.set(alongKey, scrolled.current);
          }}
          onContentSizeChange={() => {
            if (goTo.current > 0) list.current?.scrollToOffset({ offset: goTo.current, animated: false });
            goTo.current = 0;
          }}
          // Tapping the clock scrolls the page, not this.
          scrollsToTop={false}
          data={slots}
          keyExtractor={({ key }) => key}
          showsHorizontalScrollIndicator={false}
          initialNumToRender={inSight}
          windowSize={5}
          getItemLayout={(_, index) => {
            const { at = 0, wide = 0, gap = 0 } = slots[index] ?? {};
            const next = slots[index + 1]?.at ?? at + wide + gap;
            return { index, offset: sides.paddingLeft + at, length: next - at };
          }}
          contentContainerStyle={sides}
          ListFooterComponent={
            isLonger && onSeeAll ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={onSeeAll.about}
                onPress={onSeeAll.onPress}
                style={({ pressed }) => [styles.all, { height }, pressed && { opacity: 0.6 }]}>
                <View style={{ backgroundColor: wood.paper, padding: 8 }}>
                  <AppText variant="control" maxFontSizeMultiplier={1.3} style={{ color: wood.ink }}>
                    {onSeeAll.label}
                  </AppText>
                </View>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item: { key, ids, ups, at, wide, gap, divider, leans, pose }, index }) => {
            const next = slots[index + 1]?.at ?? at + wide + gap;
            const far = Math.abs(at + wide / 2 - knock.x) / size.width;
            const leaning = {
              rock,
              share:
                pose === 'lying' || (knock.id && ids.includes(knock.id))
                  ? 0
                  : (at + wide / 2 < knock.x ? -1 : 1) / (1 + far * 0.9),
              leans: leans ? -leanDegrees : 0,
            };
            return (
              <View style={{ width: next - at, height }}>
                <SlidingSpot at={at} isLanding={isLanding}>
                  {divider ? (
                    <Divider name={divider} height={height - boardFront} />
                  ) : (
                    <View style={{ width: wide, height: height - underBox }}>
                      {ids.map((id, level) => {
                        const game = byId.get(id);
                        return (
                          game && (
                            <View
                              key={id}
                              style={{
                                position: 'absolute',
                                bottom: ups[level],
                                left: 0,
                                right: 0,
                                alignItems: 'center',
                              }}>
                              <ShelvedGame
                                game={game}
                                shelf={shelf}
                                among={games}
                                size={sizeOfBox(game, width, jokes)}
                                pose={pose}
                                before={stood.get(id) ?? pose}
                                covered={level < ids.length - 1}
                                isUpper={level > 0}
                                hasName={hasNames}
                                isApart={isApart(id)}
                                isCopy={id === copyOf}
                                leaning={{ ...leaning, squash, isLanded: id === knock.id }}
                                onTurn={turnOne}
                                onTap={onTap}
                                onMenu={onMenu}
                              />
                            </View>
                          )
                        );
                      })}
                    </View>
                  )}
                </SlidingSpot>
              </View>
            );
          }}
        />
        {knock.id !== null && (
          <View pointerEvents="none" style={[styles.dust, { left: knock.left }]}>
            <Dust key={knock.count} color={wood.light} force={knock.force} />
          </View>
        )}
      </View>
    </Board>
  );
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', width: 0, height: 0 },
  copy: { opacity: 0.45 },
  shadow: { position: 'absolute', left: 8, bottom: -5, height: 9, opacity: 0.3 },
  dust: { position: 'absolute', bottom: underBox - 2, width: 0, height: 0 },
  name: {
    position: 'absolute',
    left: -7,
    bottom: -underBox + 3,
    height: 22,
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  all: { justifyContent: 'center', paddingBottom: underBox, paddingLeft: 4 },
});
