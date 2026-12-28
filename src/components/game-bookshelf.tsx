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
  inParts,
  leanDegrees,
  planDrop,
  planLeave,
  roomOf,
  toSlots,
  turned,
  unparted,
  type BoxSize,
  type ShelfLook,
  type Slot,
} from '@/domain/bookcase';
import { genres, type Game } from '@/domain/game';
import { photoIdOf } from '@/domain/picture';
import { shortPlatform } from '@/domain/platform';
import type { Pose } from '@/domain/shelf';
import { buzz, isStill } from '@/state/feel';
import { useCoverGlow } from '@/state/journal-provider';
import { usePhoto } from '@/state/photos';
import { useTheme } from '@/theme';

import { AppText } from './app-text';
import { Board, boardFront, Divider, underBox, useWood } from './bookcase/board';
import { RestingBox, type BoxLooks } from './bookcase/box';
import { TurningBox } from './bookcase/moving-box';
import { Leans, Slides, type Leaning } from './bookcase/slot-moves';
import { CoverScene } from './cover';
import { coverFor } from './cover-art';
import { coverHeight, coverWidth } from './cover-scenes';
import { CroppedPhoto } from './cropped-photo';
import { holdMs, useMovement } from './feel';
import { actionsFor, describeGame, openGame } from './game-card';
import { GameSpot, useShelfPlanner, useShelfScroll, type HeldLooks, type ShelfId } from './game-drag';
import { rectOf } from './rect';
import { SlidingText } from './sliding-text';
import { CoverRating, useSayRating } from './stars';

const headroom = 12;
/** A second tap within this time turns a game. A single one opens it after that. */
const twoTapsMs = 250;

/** The pixel art or the photo of a game, as wide as its box. */
function Picture({ game }: { game: Game }) {
  const photo = usePhoto(game.cover, 'small');
  if (photo === undefined) return null;
  return (
    <View style={{ width: '100%', aspectRatio: coverWidth / coverHeight }}>
      {photo ? (
        <CroppedPhoto photo={photo} canFit />
      ) : (
        <Svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice" viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
          <CoverScene game={game} />
        </Svg>
      )}
    </View>
  );
}

/** The player's own picture on the back. Until it is there, the title shows. */
function SpinePicture({ code }: { code: string }) {
  const photo = usePhoto(code, 'small');
  return photo ? <CroppedPhoto photo={photo} /> : null;
}

/** What the bookcase has to know about a game. */
function useLooks(game: Game): BoxLooks {
  const { covers, status, colors } = useTheme();
  const glows = useCoverGlow();
  return useMemo(
    () => ({
      id: game.id,
      title: game.title,
      facts: [game.platform && shortPlatform(game.platform), game.releaseYear ? String(game.releaseYear) : null],
      colors: covers[coverFor(game).palette],
      rim: glows && game.playState !== 'notStarted' ? status[game.playState].fill : colors.line,
      picture: <Picture game={game} />,
      spine: photoIdOf(game.spine) && <SpinePicture code={game.spine!} />,
      foot: game.rating && <CoverRating rating={game.rating} />,
    }),
    [game, covers, status, colors, glows],
  );
}

/** A box as it stands in the bookcase, only to look at. */
export function ShelfPicture({ game, pose, width }: { game: Game; pose: Pose; width: number }) {
  const looks = useLooks(game);
  const size = useMemo(() => boxSize(width), [width]);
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
  /** How it stood when it was last drawn, also in another place on the shelf. */
  before: Pose;
  covered: boolean;
  /** Lies on another one, and not on the board. */
  isUpper: boolean;
  hasName: boolean;
  leaning: Leaning;
  onTurn: (id: string, to: Pose) => void;
  onMenu: (game: Game) => void;
};

/** One game in the bookcase: a tap opens it, two taps turn it, and holding picks it up. */
const ShelvedGame = memo(function ShelvedGame({ game, shelf, among, size, pose, before, covered, isUpper, hasName, leaning, onTurn, onMenu }: BoxProps) {
  const looks = useLooks(game);
  const wood = useWood();
  const say = useSayRating();
  /** The last pose it came to rest in. While that isn't `pose`, it turns. */
  const [rest, setRest] = useState(before);
  const first = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (first.current && clearTimeout(first.current)), []);
  const { wide, tall } = roomOf(size, pose);
  const turn = () => onTurn(game.id, turned[pose]);
  const tap = () => {
    if (first.current) {
      clearTimeout(first.current);
      first.current = null;
      buzz('pick');
      return turn();
    }
    first.current = setTimeout(() => {
      first.current = null;
      openGame(game.id);
    }, twoTapsMs);
  };
  const box: HeldLooks = { looks, size, pose };
  return (
    <GameSpot game={game} shelf={shelf} among={among} box={box} style={{ width: wide, height: tall }}>
      {(hold, moves) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[game.title, describeGame(game), game.rating && say(game.rating)].filter(Boolean).join(', ')}
          accessibilityHint="Opens this game"
          {...actionsFor({ onMenu: () => onMenu(game), onHold: hold, moves: [...moves, { label: 'Turn', onPress: turn }] })}
          onPress={tap}
          onLongPress={hold}
          delayLongPress={holdMs}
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
              <Leans {...leaning} width={wide} height={tall}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  aria-hidden
                  style={[styles.middle, { left: wide / 2, top: tall / 2 - (pressed ? 4 : 0) }]}>
                  {rest === pose || isStill() ? (
                    <RestingBox looks={looks} size={size} pose={pose} covered={covered} />
                  ) : (
                    <TurningBox key={pose} looks={looks} size={size} from={rest} to={pose} onDone={() => setRest(pose)} />
                  )}
                </View>
              </Leans>
              {pose === 'cover' && hasName && (
                <View
                  style={[
                    styles.name,
                    { width: wide + 14, borderColor: wood.edge, backgroundColor: wood.paper },
                  ]}>
                  <SlidingText variant="small" maxFontSizeMultiplier={1.15} touched={pressed} textStyle={{ color: wood.ink }}>
                    {game.title}
                  </SlidingText>
                </View>
              )}
            </>
          )}
        </Pressable>
      )}
    </GameSpot>
  );
});

type Props = {
  id: ShelfId;
  games: Game[];
  coverWidth: number;
  sides: { paddingLeft: number; paddingRight: number };
  look: ShelfLook;
  /** Genres get dividers between them. */
  divided: boolean;
  hasNames: boolean;
  poseOf: (id: string) => Pose;
  onTurn: (ids: string[], to: Pose) => void;
  onMenu: (game: Game) => void;
  /** At the end of a shelf that is longer than the screen. */
  onSeeAll?: { label: string; about: string; onPress: () => void };
  /** How far along shelves were, kept while another bookcase is open, and the name of this one in it. */
  along: Map<string, number>;
  alongKey: string;
};

/** One shelf of the bookcase. It scrolls sideways, while its board stays where it is. */
export function GameBookshelf({ id: shelf, games, coverWidth: width, sides, look, divided, hasNames, poseOf, onTurn, onMenu, onSeeAll, along, alongKey }: Props) {
  const isCozy = look === 'cozy';
  const size = useMemo(() => boxSize(width), [width]);
  const window = useWindowDimensions();
  const wood = useWood();
  const list = useRef<FlatList<Slot>>(null);
  const row = useRef<ViewInstance>(null);
  const scrolled = useRef(0);
  const goTo = useRef(along.get(alongKey) ?? 0);
  const isHolding = useShelfScroll(shelf, (distance) =>
    list.current?.scrollToOffset({ offset: Math.max(0, scrolled.current + distance), animated: false }),
  );
  const shelved = useMemo(
    () => games.map((game) => ({ id: game.id, pose: poseOf(game.id), part: game.genre ? genres[game.genre] : undefined })),
    [games, poseOf],
  );
  const { slots, end } = useMemo(
    () => toSlots(divided ? inParts(shelved) : unparted(shelved), size, isCozy),
    [shelved, divided, size, isCozy],
  );
  const byId = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  /** How each one stood before, so it can turn from there, also when it lands on another stack. */
  const [stood] = useState(() => new Map<string, Pose>());
  useEffect(() => {
    for (const { id, pose } of shelved) stood.set(id, pose);
  }, [shelved, stood]);

  const height = headroom + size.height + underBox;
  const rock = useMovement(0);
  /** Where something landed, so that the others lean away from it. */
  const [knock, setKnock] = useState(0);
  const planningFor = (held: Game, pose: Pose) => ({
    items: shelved,
    held: { id: held.id, pose, part: held.genre ? genres[held.genre] : undefined },
    size,
    divided,
    isCozy,
  });
  const isLanding = useShelfPlanner(shelf, {
    plan: (held, pose, at) => {
      const from = rectOf(row.current)?.x ?? 0;
      const x = at.x - from - sides.paddingLeft + scrolled.current;
      return planDrop(planningFor(held, pose), x);
    },
    leave: (id) => {
      const held = byId.get(id);
      return held ? planLeave(planningFor(held, poseOf(id))) : {};
    },
    spotOf: (seat, pose) => {
      const rect = rectOf(row.current);
      return (
        rect && {
          x: rect.x + sides.paddingLeft + seat.x - scrolled.current,
          y: rect.y + rect.height - underBox - seat.level * size.depth - roomOf(size, pose).tall / 2,
        }
      );
    },
    onLand: (x) => {
      if (isStill()) return;
      setKnock(x - (rectOf(row.current)?.x ?? 0) - sides.paddingLeft + scrolled.current);
      rock.setValue(0);
      Animated.spring(rock, {
        toValue: 0,
        velocity: isCozy ? 60 : 26,
        stiffness: 230,
        damping: isCozy ? 9 : 15,
        mass: 1,
        useNativeDriver: true,
      }).start();
    },
  });
  const turnOne = (id: string, to: Pose) => onTurn([id], to);
  const inSight = Math.max(4, slots.filter(({ at }) => at < window.width).length);
  const isLonger = end > window.width - sides.paddingLeft - sides.paddingRight + 20;
  return (
    <Board>
      <View ref={row} collapsable={false} style={{ height }}>
        <FlatList
          ref={list}
          horizontal
          scrollEnabled={!isHolding}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            scrolled.current = nativeEvent.contentOffset.x;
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
          renderItem={({ item: { key, ids, at, wide, gap, divider, leans, pose }, index }) => {
            const next = slots[index + 1]?.at ?? at + wide + gap;
            const far = Math.abs(at + wide / 2 - knock) / size.width;
            const leaning = {
              rock,
              share: pose === 'lying' ? 0 : (at + wide / 2 < knock ? -1 : 1) / (1 + far * 0.9),
              leans: leans ? -leanDegrees : 0,
            };
            return (
              <View style={{ width: next - at, height }}>
                <Slides at={at} isLanding={isLanding}>
                  {divider ? (
                    <Divider name={divider} height={height - boardFront} />
                  ) : (
                    <View style={{ width: wide, height: height - underBox }}>
                      {ids.map((id, level) => {
                        const game = byId.get(id);
                        return (
                          game && (
                            <View key={id} style={{ position: 'absolute', bottom: level * size.depth }}>
                              <ShelvedGame
                                game={game}
                                shelf={shelf}
                                among={games}
                                size={size}
                                pose={pose}
                                before={stood.get(id) ?? pose}
                                covered={level < ids.length - 1}
                                isUpper={level > 0}
                                hasName={hasNames}
                                leaning={leaning}
                                onTurn={turnOne}
                                onMenu={onMenu}
                              />
                            </View>
                          )
                        );
                      })}
                    </View>
                  )}
                </Slides>
              </View>
            );
          }}
        />
      </View>
    </Board>
  );
}


const styles = StyleSheet.create({
  middle: { position: 'absolute', width: 0, height: 0 },
  shadow: { position: 'absolute', left: 8, bottom: -5, height: 9, opacity: 0.3 },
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
