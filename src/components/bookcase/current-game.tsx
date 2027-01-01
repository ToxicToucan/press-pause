/** The Current game shelf at the top of Home, with the game that is being played on a stand. */

import { router } from 'expo-router';
import { useMemo, useState, type PropsWithChildren, type Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import { describeDay } from '@/domain/basics/dates';
import type { Game } from '@/domain/games/game';
import { layStand, type StandLayout } from '@/domain/shelves/stand';
import { useConsoleJokes } from '@/state/preferences';
import { useToday } from '@/state/today';
import { borderWidth, space, useTheme } from '@/theme';

import { Button } from '@/components/ui/button';
import { writeEntry } from '@/components/journal/entry-actions';
import { useAnimatedNumber } from '@/components/touch/motion';
import { ShelvedGame, useLooks } from '@/components/library/game-bookshelf';
import { openGame } from '@/components/library/game-card';
import { DropArea, useDropSpot, useShelfPlanner } from '@/components/library/drag/drag-area';
import type { DropPlace } from '@/components/library/drag/game-dragger';
import { AppText } from '@/components/ui/app-text';
import { Menu } from '@/components/ui/menu';
import { LastGuide, LeftOff, SwitchGame } from '@/components/session/now-playing';
import { rectOf } from '@/components/ui/rect';
import { Selecting } from '@/components/library/selecting';
import { SessionButtons } from '@/components/session/session-button';
import { openRecap } from '@/components/session/session-list';
import { StatusTag } from '@/components/library/status-tag';
import { useSessionClock } from '@/components/session/timer';
import { Board, BoardFront, underBox } from './shelf-boards';
import { consoleOf } from './console-of-game';
import { screenPixel } from './console-picture';
import { sizeOfBox } from './packaging';
import { SmallBack, SmallConsole } from './small-pictures';
import { SignHeading } from './sign-heading';
import { Stand, type StandHandle } from './stand';

export const currentName = 'Current game';
/** From the left edge of the shelf, because some boxes are wider than the stand. */
const inset = 8;
const headroom = 10;

type Props = {
  ref: Ref<StandHandle>;
  /** Every game that could be here, starting with the one that is. */
  playing: Game[];
  coverWidth: number;
  /** How wide the page is, and the room at its sides. */
  width: number;
  sides: { paddingLeft: number; paddingRight: number };
  isClosed: boolean;
  onToggle: () => void;
  /** While games are being selected, only the stand is there. */
  isPicking: boolean;
  console: { isIn: (id: string) => boolean; isOn: boolean; isLidUp: boolean };
  onPlay: (game: Game) => void;
  onMenu: (game: Game) => void;
  onHide: () => void;
};

/** The first shelf: the game that is played now, on a stand beside its console, with everything for picking it up again. */
export function CurrentGame({
  ref,
  playing,
  coverWidth,
  width,
  sides,
  isClosed,
  onToggle,
  isPicking,
  console,
  onPlay,
  onMenu,
  onHide,
}: Props) {
  const jokes = useConsoleJokes();
  const [menu, setMenu] = useState<'more' | 'switch' | null>(null);
  const game = playing.length > 0 ? playing[0] : null;
  const art = game && consoleOf(game, jokes);
  // Where the console, the screen and the box go depends on how wide the page is, so it is worked out once
  // for each width.
  const layout = useMemo(
    () => layStand(coverWidth, art, screenPixel(), width - sides.paddingLeft - sides.paddingRight - inset),
    [coverWidth, art, width, sides.paddingLeft, sides.paddingRight],
  );
  return (
    <View>
      <BoardFront height={18} />
      <DropArea shelf="stand" part="head">
        <SignHeading
          mark={<StatusTag state="playing" />}
          name={currentName}
          count={null}
          sides={sides}
          isClosed={isClosed}
          onToggle={onToggle}
          action={
            playing.length > 1 && !isPicking
              ? { label: 'Switch', about: 'Switch game', onPress: () => setMenu('switch') }
              : undefined
          }
        />
      </DropArea>
      {isClosed ? (
        <BoardFront />
      ) : (
        <>
          <DropArea shelf="stand" part="row">
            <Board>
              <View
                pointerEvents={isPicking ? 'none' : 'auto'}
                style={{
                  paddingLeft: sides.paddingLeft + inset,
                  paddingTop: headroom,
                  paddingBottom: underBox - 2,
                }}>
                {game ? (
                  // It isn't there to be ticked. That is what its own shelf is for.
                  <Selecting value={null}>
                    <OnStand
                      key={game.id}
                      ref={ref}
                      game={game}
                      layout={layout}
                      width={coverWidth}
                      console={console}
                      onPlay={() => onPlay(game)}
                      onMenu={onMenu}
                    />
                  </Selecting>
                ) : (
                  <Stand
                    ref={ref}
                    layout={layout}
                    art={null}
                    title={null}
                    picture={null}
                    isIn={false}
                    isOn={false}
                    plate="Nothing yet"
                    onPlay={() => undefined}
                    onPick={() => router.push('/pick')}
                  />
                )}
              </View>
            </Board>
          </DropArea>
          {game && !isPicking && <Actions game={game} sides={sides} onMore={() => setMenu('more')} />}
        </>
      )}
      {menu === 'switch' && <SwitchGame playing={playing} onClose={() => setMenu(null)} />}
      {menu === 'more' && game && (
        <Menu
          title={game.title}
          onClose={() => setMenu(null)}
          items={[
            { label: 'Open game', onPress: () => openGame(game.id) },
            { label: 'Recap', onPress: () => openRecap(game.id) },
            ...(playing.length > 1 ? [{ label: 'Switch game', onPress: () => setMenu('switch') }] : []),
            { label: 'Hide this shelf', onPress: onHide },
            { label: 'More', onPress: () => onMenu(game) },
          ]}
        />
      )}
    </View>
  );
}

type OnStandProps = Pick<Props, 'ref' | 'console' | 'onMenu'> & {
  game: Game;
  layout: StandLayout;
  width: number;
  onPlay: () => void;
};

/** The box on the stand, with its console and monitor. */
function OnStand({ ref, game, layout, width, console, onPlay, onMenu }: OnStandProps) {
  const now = useToday();
  const jokes = useConsoleJokes();
  const looks = useLooks(game);
  const size = sizeOfBox(game, width, jokes);
  const session = useSessionClock(game.id);
  const still = useAnimatedNumber(0);
  const [place, setPlace] = useState<ViewInstance | null>(null);
  const middle = { x: layout.boxX, up: layout.boxUp };
  // The stand is a shelf like the others to the dragging, only with room for one game. These are the
  // questions every shelf has to answer.
  useShelfPlanner('stand', {
    plan: (held) => ({
      spot: null,
      shifts: {},
      seats: held.map(() => ({ x: 0, up: 0, level: 0 })),
      apart: false,
    }),
    leave: () => ({}),
    besides: () => [null, null],
    poseOf: () => 'cover',
    show: () => undefined,
    still: () => undefined,
    spotOf: (_, __, own) => {
      const rect = rectOf(place);
      return rect && { x: rect.x + middle.x, y: rect.y + rect.height - middle.up - (own ?? size).height / 2 };
    },
    onLift: () => undefined,
    onLand: () => undefined,
  });
  // What the little sign says: how it goes with the timer, or else the last day it was played.
  const plate =
    session && session.state !== 'none'
      ? session.state === 'paused'
        ? 'Paused'
        : 'Playing'
      : game.lastPlayedAt
        ? describeDay(game.lastPlayedAt, now)
        : 'Ready';
  return (
    <View ref={setPlace} collapsable={false} style={{ width: layout.width, height: layout.height }}>
      <Stand
        ref={ref}
        layout={layout}
        art={consoleOf(game, jokes)}
        title={game.title}
        picture={looks.picture}
        isIn={console.isIn(game.id)}
        isOn={console.isOn}
        isLidUp={console.isLidUp}
        plate={plate}
        onPlay={onPlay}
        onPick={onPlay}
      />
      <View style={{ position: 'absolute', left: middle.x - size.width / 2, bottom: middle.up }}>
        <ShelvedGame
          game={game}
          shelf="stand"
          among={alone}
          size={size}
          pose="cover"
          isApart={false}
          before="cover"
          covered={false}
          isUpper={false}
          hasName={false}
          leaning={{ rock: still, squash: still, share: 0, leans: 0, isLanded: false }}
          onTap={onPlay}
          onMenu={onMenu}
        />
      </View>
    </View>
  );
}
const alone: Game[] = [];

/** What the player does most with it, right under the shelf. */
function Actions({ game, sides, onMore }: { game: Game; sides: Props['sides']; onMore: () => void }) {
  const { id, title } = game;
  return (
    <View style={[styles.actions, sides]}>
      <LeftOff game={game} />
      <LastGuide gameId={id} />
      <View style={styles.row}>
        <SessionButtons small memo game={game} />
      </View>
      <View style={styles.row}>
        <View style={styles.grows}>
          <Button
            label="+ Note"
            kind="quiet"
            small
            accessibilityLabel={`Write a note for ${title}`}
            onPress={() => writeEntry({ id, kind: 'note' })}
          />
        </View>
        <View style={styles.grows}>
          <Button
            label="+ To-do"
            kind="quiet"
            small
            accessibilityLabel={`Write a to-do for ${title}`}
            onPress={() => writeEntry({ id, kind: 'todo' })}
          />
        </View>
        <View style={styles.grows}>
          <Button label="More" kind="quiet" small accessibilityLabel={`More for ${title}`} onPress={onMore} />
        </View>
      </View>
    </View>
  );
}

/** One of the two spots. It lights up while the held box is on it. */
function DropSpot({ name, label, children }: PropsWithChildren<{ name: DropPlace; label: string }>) {
  const { colors } = useTheme();
  const { place, isOver } = useDropSpot(name);
  return (
    <View
      ref={place}
      collapsable={false}
      testID={`drop-${name}`}
      style={[
        styles.spot,
        { borderColor: colors.line, backgroundColor: isOver ? colors.accent : colors.surfaceRaised },
      ]}>
      <View style={styles.spotPicture}>{children}</View>
      <AppText variant="small" tone={isOver ? 'onAccent' : 'onSurfaceRaised'} maxFontSizeMultiplier={1.2}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * Hang under the names of the bookcases while a game is carried. Dropped on the back of its box, that comes up
 * close. Dropped on the console, the game is played.
 */
export function DropSpots({ game, canPlay }: { game: Game; canPlay: boolean }) {
  const art = consoleOf(game, useConsoleJokes());
  return (
    <View pointerEvents="none" style={styles.spots}>
      <DropSpot name="flip" label="Flip it">
        <SmallBack game={game} height={58} />
      </DropSpot>
      {canPlay && (
        <DropSpot name="play" label="Play">
          <SmallConsole art={art} width={64} />
        </DropSpot>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.sm, paddingTop: 10, paddingBottom: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grows: { flexGrow: 1 },
  spots: { position: 'absolute', right: 6, top: 0, zIndex: 5, flexDirection: 'row', gap: space.sm },
  spot: {
    minWidth: 88,
    alignItems: 'center',
    paddingHorizontal: space.sm,
    paddingTop: 6,
    paddingBottom: 2,
    borderWidth,
    borderTopWidth: 0,
  },
  spotPicture: { minHeight: 58, alignItems: 'center', justifyContent: 'center' },
});
