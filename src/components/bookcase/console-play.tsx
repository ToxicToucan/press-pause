/**
 * Playing a game from the bookcase: the game goes into the console, the console goes on, and the
 * game's page grows out of the monitor.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Moving, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { Game } from '@/domain/games/game';
import { isMotionReduced } from '@/state/haptics';
import { useConsoleJokes } from '@/state/preferences';
import { useTheme } from '@/theme';

import { useLooks } from '@/components/library/game-bookshelf';
import { GameAhead } from '@/components/game/preload-game';
import { openGame } from '@/components/library/game-card';
import type { Rect } from '@/components/ui/rect';
import { twiceMs } from '@/components/touch/double-tap';
import { consoleOf } from './console-of-game';
import { Art } from './box-front';
import { IntoConsole } from './into-console';
import { sizeOfBox } from './packaging';
import type { StandHandle, StandSpots } from './stand';

/** A moment to see that it is on, before the page comes out of the monitor. */
const lightMs = 150;
const growMs = 190;
/** The stand should know the game long before this. If not, its page opens by itself. */
const longestAsk = 800;

/** Where its box is now, in the window. Without it, the box comes from the stand. */
export type PlayFrom = { rect: Rect; isOpen: boolean } | null;
type Step = { game: Game } & (
  | { kind: 'asks'; from: PlayFrom; isStraight: boolean; onTaken?: () => void }
  | { kind: 'into'; start: Rect; isOpen: boolean; spots: StandSpots }
  | { kind: 'lit'; glass: Rect }
  | { kind: 'opens' | 'away' | 'shuts'; glass: Rect | null }
);

type Props = {
  stand: RefObject<StandHandle | null>;
  /** The game that is on the stand by now. */
  onStand: Game | null;
  /** Nothing is held or on its way. */
  isReady: boolean;
  /** How wide an everyday case is there. */
  width: number;
  /** Of the page, in the window. */
  pageRect: () => Rect | null;
  /** Of the box on the stand. */
  boxRect: (id: string) => Rect | null;
  /** Takes that box off the stand while it is drawn over the page. */
  hold: (id: string, isOut: boolean) => void;
  /** Brings the stand in sight, and gives how to go back to where the page was. */
  bringUp: () => (() => void) | null;
  top: number;
};

/**
 * Playing a game: its box opens over the console, the game goes in, the console goes on, and the page comes out of
 * the monitor. Back from there, it all goes off again. Two quick taps skip what is left.
 */
export function useConsolePlay({
  stand,
  onStand,
  isReady,
  width,
  pageRect,
  boxRect,
  hold,
  bringUp,
  top,
}: Props) {
  const jokes = useConsoleJokes();
  const [step, setStep] = useState<Step | null>(null);
  /** What is in the console, for as long as the app is open. */
  const [loaded, setLoaded] = useState<string | null>(null);
  const [isLidUp, setIsLidUp] = useState(false);
  const goBack = useRef<(() => void) | null>(null);
  const id = step?.game.id ?? null;
  const kind = step?.kind;
  const [page, setPage] = useState<Rect>({ x: 0, y: 0, width: 0, height: 0 });
  const window = useWindowDimensions();
  /** How large the window was when it began. */
  const [began, setBegan] = useState(window);

  const enter = (game: Game, glass: Rect | null) => {
    setStep({ kind: 'away', game, glass });
    openGame(game.id, 'box');
  };
  const light = (game: Game, glass: Rect, isSkipped: boolean) => {
    setLoaded(game.id);
    setIsLidUp(false);
    setStep({ kind: isSkipped ? 'opens' : 'lit', game, glass });
  };
  const look = useEffectEvent(async () => {
    if (step?.kind !== 'asks') return;
    const { game, from, isStraight, onTaken } = step;
    const spots = await stand.current?.find();
    if (!spots) return false;
    if (isStraight || isMotionReduced()) {
      setLoaded(game.id);
      enter(game, spots.glass);
    } else {
      const start = from?.rect ?? boxRect(game.id);
      if (spots.console && start && loaded !== game.id) {
        setLoaded(null);
        setStep({ kind: 'into', game, start, isOpen: from?.isOpen ?? false, spots });
      } else light(game, spots.glass, false);
    }
    onTaken?.();
    return true;
  });
  const asks = kind === 'asks' && isReady && onStand?.id === id;
  useEffect(() => {
    if (!asks) return;
    let isOver = false;
    // Drawn with this game, and scrolled to its place.
    const wait = setTimeout(async () => {
      while (!isOver && (await look()) === false) await new Promise((next) => setTimeout(next, 60));
    }, 32);
    return () => {
      isOver = true;
      clearTimeout(wait);
    };
  }, [asks]);
  const giveUp = useEffectEvent(() => {
    if (step?.kind !== 'asks') return;
    step.onTaken?.();
    enter(step.game, null);
  });
  useEffect(() => {
    if (kind !== 'asks' || !isReady) return;
    const timer = setTimeout(giveUp, longestAsk);
    return () => clearTimeout(timer);
  }, [kind, isReady]);
  const isOut = kind === 'into';
  const take = useEffectEvent((game: string, isGone: boolean) => hold(game, isGone));
  useEffect(() => {
    if (!isOut || !id) return;
    take(id, true);
    return () => take(id, false);
  }, [isOut, id]);
  const goOn = useEffectEvent(() => step?.kind === 'lit' && setStep({ ...step, kind: 'opens' }));
  // Such as a laser that burns out.
  const then = kind === 'lit' && step ? consoleOf(step.game, jokes)?.then : undefined;
  const litMs = then ? then.ms * then.frames.length : lightMs;
  useEffect(() => {
    if (kind !== 'lit') return;
    const timer = setTimeout(goOn, litMs);
    return () => clearTimeout(timer);
  }, [kind, litMs]);
  const end = () => {
    setStep(null);
    goBack.current?.();
    goBack.current = null;
  };
  const endNow = useEffectEvent(end);
  const comeBack = useCallback(() => {
    setStep((now) => (now?.kind === 'away' ? { ...now, kind: 'shuts' } : now));
  }, []);
  useFocusEffect(comeBack);
  const grown = () => {
    if (step?.kind === 'opens') enter(step.game, step.glass);
    else if (step?.kind === 'shuts') end();
  };
  // An iPhone Duo that was opened or closed meanwhile has its monitor somewhere else.
  const isOther = began.width !== window.width || began.height !== window.height;
  const isShut =
    kind === 'shuts' && (isMotionReduced() || isOther || !(step && 'glass' in step && step.glass));
  useEffect(() => {
    if (!isShut) return;
    const timer = setTimeout(endNow, 0);
    return () => clearTimeout(timer);
  }, [isShut]);

  return {
    /** Goes on the stand right away, before that is saved. */
    wanted: id,
    isBusy: step !== null,
    /** For the picture of the stand. */
    isIn: (game: string) => loaded === game && kind !== 'into',
    isOn: kind === 'lit' || kind === 'opens' || kind === 'away',
    isLidUp,
    /** `onTaken` is called once the box is drawn here. `isStraight` leaves out everything before the page. */
    play: (
      game: Game,
      from: PlayFrom = null,
      { isStraight = false, onTaken }: { isStraight?: boolean; onTaken?: () => void } = {},
    ) => {
      if (step) return;
      goBack.current = bringUp();
      setIsLidUp(false);
      setBegan(window);
      setPage(pageRect() ?? page);
      setStep({ kind: 'asks', game, from, isStraight, onTaken });
    },
    /** Goes over the page. */
    layer: step && (
      <>
        {step.kind !== 'away' && step.kind !== 'shuts' && <GameAhead id={step.game.id} />}
        {step.kind === 'into' && step.spots.console && (
          <BoxOverConsole
            step={step}
            machine={step.spots.console}
            page={page}
            width={width}
            top={top}
            onLidUp={() => setIsLidUp(true)}
            onIn={(isSkipped) => light(step.game, step.spots.glass, isSkipped)}
          />
        )}
        {step.kind === 'lit' && <TapBlocker onTwice={() => setStep({ ...step, kind: 'opens' })} />}
        {(step.kind === 'opens' || step.kind === 'away' || step.kind === 'shuts') &&
          step.glass &&
          !isMotionReduced() &&
          !(isOther && step.kind !== 'opens') && (
            <PageFromMonitor
              game={step.game}
              glass={step.glass}
              page={page}
              goal={step.kind === 'shuts' ? 'shuts' : 'opens'}
              onThere={grown}
            />
          )}
      </>
    ),
  };
}

/** The box over the console, drawn from the corner of the window. */
function BoxOverConsole({
  step,
  machine,
  page,
  width,
  top,
  onLidUp,
  onIn,
}: {
  step: Extract<Step, { kind: 'into' }>;
  machine: Rect;
  page: Rect;
  width: number;
  top: number;
  onLidUp: () => void;
  onIn: (isSkipped: boolean) => void;
}) {
  const { game, start, isOpen } = step;
  const jokes = useConsoleJokes();
  const looks = useLooks(game);
  const window = useWindowDimensions();
  const art = consoleOf(game, jokes);
  if (!art) return null;
  return (
    // It covers the whole window, also where this page doesn't reach. So it starts as far left and up as
    // the page itself is from the corner.
    <View
      style={{
        position: 'absolute',
        left: -page.x,
        top: -page.y,
        width: window.width,
        height: window.height,
      }}>
      <IntoConsole
        art={art}
        looks={looks}
        size={sizeOfBox(game, width, jokes)}
        caseWidth={width}
        start={start}
        isOpen={isOpen}
        console={machine}
        top={top}
        onLidUp={onLidUp}
        onIn={onIn}
      />
    </View>
  );
}

/** Nothing under it can be tapped meanwhile. */
function TapBlocker({ onTwice }: { onTwice: () => void }) {
  const last = useRef(0);
  return (
    <Pressable
      accessible={false}
      onPressIn={() => {
        const now = Date.now();
        if (now - last.current < twiceMs) onTwice();
        last.current = now;
      }}
      style={StyleSheet.absoluteFill}
    />
  );
}

/** The page grows out of the glass of the monitor, or goes back in. Behind the real one it waits at its full size. */
function PageFromMonitor({
  game,
  glass,
  page,
  goal,
  onThere,
}: {
  game: Game;
  glass: Rect;
  page: Rect;
  goal: 'opens' | 'shuts';
  onThere: () => void;
}) {
  const { colors } = useTheme();
  const { picture } = useLooks(game);
  const size = useSharedValue(goal === 'opens' ? 0 : 1);
  const there = useEffectEvent(onThere);
  useEffect(() => {
    size.set(
      withTiming(goal === 'opens' ? 1 : 0, {
        duration: growMs,
        easing: goal === 'opens' ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      }),
    );
    // The real page takes a moment to be drawn, so it begins on the way, or a dark page waits for it.
    const timer = setTimeout(there, goal === 'opens' ? growMs / 2 : growMs + 16);
    return () => clearTimeout(timer);
  }, [goal, size]);
  const [x, y] = [glass.x - page.x, glass.y - page.y];
  const [wide, high] = [glass.width / Math.max(1, page.width), glass.height / Math.max(1, page.height)];
  const grows = useAnimatedStyle(() => {
    const now = size.get();
    return {
      transform: [
        { translateX: x * (1 - now) },
        { translateY: y * (1 - now) },
        { scaleX: wide + (1 - wide) * now },
        { scaleY: high + (1 - high) * now },
      ],
    };
  });
  // It is the cover on the glass first. A little of it stays until the page is drawn, so nothing goes dark.
  const fades = useAnimatedStyle(() => ({ opacity: 1 - size.get() ** 3 * 0.75 }));
  return (
    <View
      testID="from-glass"
      onStartShouldSetResponder={() => true}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={StyleSheet.absoluteFill}>
      <Moving.View
        style={[
          styles.page,
          { width: page.width, height: page.height, backgroundColor: colors.background },
          grows,
        ]}>
        <Moving.View style={fades}>
          <Art wide={page.width} high={page.height}>
            {picture}
          </Art>
        </Moving.View>
      </Moving.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', transformOrigin: 'top left' },
});
