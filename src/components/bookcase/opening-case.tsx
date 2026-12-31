/**
 * Moves the case that opens from a box. The movement is worked out in src/domain/shelves/opening-
 * case.ts.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Moving, {
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { times, type Matrix } from '@/domain/shelves/bookcase';
import {
  aroundBooklet,
  atOneDepth,
  backOfCase,
  startOpening,
  bookletStretch,
  caseShape,
  startClosing,
  dustOf,
  facesPlayer,
  hasRisen,
  isInSight,
  lightOn,
  openCase,
  piecesOf,
  placeCase,
  plastic,
  sheetOf,
  shutCase,
  stepCase,
  untilClick,
  type CaseBuild,
  type CaseShape,
  type CaseState,
  type Felt,
  type Piece,
  type Placed,
  type Speck,
  type Tint,
} from '@/domain/shelves/opening-case';
import { caseSounds } from '@/domain/app/sounds';
import { buzz } from '@/state/haptics';
import { useCaseSound } from '@/state/preferences';
import { play } from '@/state/sounds';

import { isWeb } from './box';

/** Steps this short keep the springs calm on a slow frame. */
const stepSeconds = 1 / 240;
const longestFrame = 0.05;
/** The page of the game fades in over the booklet from here on. */
const pageComes = 0.86;

/** Where the back of the box is while the case moves, from the middle of the page it lies on. Null when it is at rest. */
export type CasedBack = { matrix: Matrix; opacity: number } | null;

const feels: Record<Felt, Parameters<typeof buzz>[0] | null> = {
  none: null,
  gives: 'pick',
  clicks: 'tick',
  lands: 'hold',
  opens: 'tick',
  shuts: 'hold',
};

type Props = {
  near: { width: number; height: number };
  /** The page behind it, with its middle from the middle of the back. */
  page: { width: number; height: number };
  shift: { x: number; y: number };
  /** `shuts` once the player is back from the page of the game. */
  goal: 'opens' | 'shuts';
  back: SharedValue<CasedBack>;
  /** From 0 to 1. */
  dust: number;
  /** What the box holds, for a round disc or a cartridge. */
  thing: ReactNode;
  /** The first page of the booklet. */
  booklet: ReactNode;
  background: string;
  /** What shape the case has, and how deep it is. */
  build: CaseBuild;
  /** The color of its plastic, or of the cardboard. */
  tint: string;
  onOpened: () => void;
  onShut: () => void;
};

/** The case of a box that is opened from its back, drawn behind that back. See `src/domain/shelves/opening-case.ts`. */
export function OpeningCase({
  near,
  page,
  shift,
  goal,
  back,
  dust,
  thing,
  booklet,
  background,
  build,
  tint,
  onOpened,
  onShut,
}: Props) {
  const [nearWide, nearHigh, wide, high, x, y] = [
    near.width,
    near.height,
    page.width,
    page.height,
    shift.x,
    shift.y,
  ];
  // The measures are taken apart into numbers above, so this is only worked out again when one of them
  // really changed.
  const shape = useMemo(
    () => caseShape({ width: nearWide, height: nearHigh }, { width: wide, height: high }, { x, y }, build),
    [build, nearWide, nearHigh, wide, high, x, y],
  );
  const { under, over, lid } = useMemo(() => aroundBooklet(piecesOf(shape)), [shape]);
  const color = useMemo<Tint>(() => partsOf(tint), [tint]);
  const specks = useMemo(() => dustOf(dust, shape), [dust, shape]);
  // How the box stands right now. `stepCase` moves it on, and everything that is drawn below reads it.
  const state = useSharedValue<CaseState>(goal === 'opens' ? startOpening(shutCase) : openCase);
  const placed = useDerivedValue(() => placeCase(shape, state.get()));
  const told = useSharedValue({ beat: 0, isOpen: false, isShut: false, heard: 'none' });
  /** Since the click, in ms on a clock. */
  const since = useSharedValue(-1);
  useEffect(() => {
    if (goal === 'shuts') state.set(startClosing(state.get()));
  }, [goal, state]);
  const feel = (felt: Felt) => {
    const kind = feels[felt];
    if (kind) buzz(kind);
  };
  const { opens, shuts, clickIn } = caseSounds[useCaseSound() ?? 'soft'];
  useFrameCallback(({ timeSincePreviousFrame }) => {
    // First the movement, in small steps.
    let now = state.get();
    const said = { ...told.get() };
    let left = Math.min(longestFrame, (timeSincePreviousFrame ?? 16) / 1000);
    if (since.get() >= 0) since.set(since.get() + left * 1000);
    while (left > 0) {
      const dt = Math.min(stepSeconds, left);
      left -= dt;
      now = stepCase(now, dt);
      if (now.beat !== said.beat) {
        said.beat = now.beat;
        if (now.felt === 'clicks') since.set(0);
        scheduleOnRN(feel, now.felt);
      }
    }
    // Then the sound. It is started a little early, since each file has some silence before its click.
    const until = untilClick(now);
    const isOpening = now.phase === 'opens';
    const sound = isOpening ? opens : shuts;
    if (until !== null && until <= (isOpening ? clickIn.opens : clickIn.shuts) && said.heard !== sound) {
      said.heard = sound;
      scheduleOnRN(play, sound);
    }
    // Then the page is told, once each, that the box is open enough or is shut.
    if (!said.isOpen && now.phase !== 'shuts' && now.grown > pageComes) {
      said.isOpen = true;
      scheduleOnRN(onOpened);
    }
    if (!said.isShut && now.phase === 'rests') {
      said.isShut = true;
      scheduleOnRN(onShut);
    }
    told.set(said);
    state.set(now);
    if (now.phase === 'rests') back.set(null);
    else {
      const matrix = backOfCase(shape, placeCase(shape, now));
      back.set({ matrix: atOneDepth(matrix), opacity: facesPlayer(matrix) > 0 ? 1 : 0 });
    }
  });
  // Drawn from the back to the front, because the phone doesn't work out by itself what is in front of
  // what.
  const draw = (piece: Piece) => (
    <CasePiece key={piece.key} piece={piece} shape={shape} state={state} placed={placed} color={color}>
      {piece.look === 'thing' ? thing : null}
    </CasePiece>
  );
  return (
    <View
      testID="opening-case"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={styles.middle}>
      {under.map(draw)}
      <Sheet shape={shape} state={state} placed={placed} background={background}>
        {booklet}
      </Sheet>
      {over.map((piece) => (
        <CasePiece
          key={piece.key}
          isOver
          piece={piece}
          shape={shape}
          state={state}
          placed={placed}
          color={color}
        />
      ))}
      {lid.map(draw)}
      {shape.isTwo && <Sheet isSecond shape={shape} state={state} placed={placed} background={background} />}
      {specks.map((speck, at) => (
        <Dust key={at} speck={speck} since={since} />
      ))}
    </View>
  );
}

const placedAt = (matrix: Matrix) => {
  'worklet';
  const flat = atOneDepth(matrix);
  return [isWeb ? { matrix3d: flat } : { matrix: flat }] as unknown as ViewStyle['transform'];
};

const partsOf = (hex: string): Tint => {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return [red, green, blue];
};

type PieceProps = {
  piece: Piece;
  shape: CaseShape;
  state: SharedValue<CaseState>;
  placed: SharedValue<Placed>;
  color: Tint;
  /** Drawn over the booklet, for as long as that lies below it. */
  isOver?: boolean;
  children?: ReactNode;
};

/** One flat piece of the case, which hides while its back faces the player. */
function CasePiece({ piece, shape, state, placed, color, isOver, children }: PieceProps) {
  // A piece belongs to a part that moves, such as the lid, and has its own place on that part. The two
  // movements put together say where it is.
  const { part, look, place, facing, way, width, height } = piece;
  const { edge, round, deep } = shape;
  const style = useAnimatedStyle(() => {
    const now = placed.get();
    const matrix = times(now[part], place);
    const moment = state.get();
    const isShown =
      facesPlayer(matrix) * way > 0 && isInSight(look, moment) && !(isOver && hasRisen(shape, moment));
    return {
      opacity: isShown ? 1 : 0,
      transform: placedAt(matrix),
      ...(facing && look !== 'notch' && { backgroundColor: plastic(lightOn(facing, part, now), color) }),
    };
  });
  // The two halves are rounded on opposite sides, and square where they meet.
  const corners =
    part === 'booklet'
      ? { borderTopLeftRadius: round, borderBottomLeftRadius: round }
      : { borderTopRightRadius: round, borderBottomRightRadius: round };
  return (
    <Moving.View
      style={[
        { position: 'absolute', width, height, left: -width / 2, top: -height / 2 },
        look === 'rim' && [corners, { borderWidth: edge, borderColor: plastic(0.9, color) }],
        look === 'notch' && [
          styles.notch,
          { borderTopLeftRadius: deep * 0.4, borderBottomLeftRadius: deep * 0.4 },
        ],
        style,
      ]}>
      {/* A lip along the seam, with light on it, as on a molded box. */}
      {look === 'lipAcross' && (
        <>
          <View style={[styles.across, styles.shade, { top: '64%', height: '7%' }]} />
          <View style={[styles.across, styles.light, { top: '71%', height: '24%' }]} />
          <View style={[styles.across, styles.shade, { top: '95%', bottom: 0 }]} />
        </>
      )}
      {look === 'lipDown' && (
        <>
          <View style={[styles.down, styles.shade, { left: '64%', width: '7%' }]} />
          <View style={[styles.down, styles.light, { left: '71%', width: '24%' }]} />
          <View style={[styles.down, styles.shade, { left: '95%', right: 0 }]} />
        </>
      )}
      {look === 'rim' && <View style={[styles.shine, corners, { margin: -edge * 0.45 }]} />}
      {look === 'floor' && <View style={[styles.ridge, { margin: edge }]} />}
      {look === 'spine' &&
        ['5%', '91%'].map((left) => (
          <View key={left} style={[styles.down, styles.light, { left: left as `${number}%`, width: '4%' }]} />
        ))}
      {children}
    </Moving.View>
  );
}

type SheetProps = {
  shape: CaseShape;
  state: SharedValue<CaseState>;
  placed: SharedValue<Placed>;
  background: string;
  isSecond?: boolean;
  children?: ReactNode;
};

/** A side of the page. The booklet lies under four clips until it grows out of them. */
function Sheet({ shape, state, placed, background, isSecond, children }: SheetProps) {
  // On a wide screen the box opens over two pages, like a book.
  const width = shape.isTwo ? shape.page.width / 2 : shape.page.width;
  const { height } = shape.page;
  const style = useAnimatedStyle(() => {
    const now = state.get();
    const matrix = sheetOf(shape, placed.get(), now, Boolean(isSecond));
    const shown = isSecond ? Math.min(1, now.grown * 2.4) : 1;
    return {
      opacity: facesPlayer(matrix) > 0 && isInSight('sheet', now) ? shown : 0,
      transform: placedAt(matrix),
    };
  });
  // The page of the game comes next, so what was printed on the booklet makes way for it.
  const print = useAnimatedStyle(() => {
    const { grown } = state.get();
    return {
      opacity: Math.max(0, Math.min(1, (0.8 - grown) * 3)),
      transform: [{ scaleY: bookletStretch(shape, grown) }],
    };
  });
  // The clips that hold the booklet fade as it grows, and the shade of the lid goes as the lid lifts.
  const clips = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - state.get().grown * 8) }));
  const shade = useAnimatedStyle(() => ({ opacity: 0.62 * (1 - Math.min(1, state.get().lid / 110)) }));
  return (
    <Moving.View
      style={[
        {
          position: 'absolute',
          overflow: 'hidden',
          backgroundColor: background,
          width,
          height,
          left: -width / 2,
          top: -height / 2,
        },
        style,
      ]}>
      {children && (
        <Moving.View style={[StyleSheet.absoluteFill, styles.fromTop, print]}>{children}</Moving.View>
      )}
      {!isSecond && (
        <>
          <Moving.View style={[StyleSheet.absoluteFill, clips]}>
            <Clips lies={shape.lies} width={width} height={height} />
          </Moving.View>
          <Moving.View style={[StyleSheet.absoluteFill, styles.dark, shade]} />
        </>
      )}
    </Moving.View>
  );
}

/** Half-moons at both sides of the booklet. */
function Clips({ lies, width, height }: { lies: boolean; width: number; height: number }) {
  // They sit on the long sides, which are above and below in a case that lies down.
  const long = (lies ? width : height) * 0.09;
  const deep = (lies ? height : width) * 0.05;
  return [0.22, 0.7].flatMap((at) =>
    [true, false].map((first) => (
      <View
        key={`${at}/${first}`}
        style={[
          styles.clip,
          lies
            ? {
                left: width * at,
                width: long,
                height: deep,
                ...(first
                  ? { top: 0, borderBottomLeftRadius: deep, borderBottomRightRadius: deep }
                  : { bottom: 0, borderTopLeftRadius: deep, borderTopRightRadius: deep }),
              }
            : {
                top: height * at,
                height: long,
                width: deep,
                ...(first
                  ? { left: 0, borderTopRightRadius: deep, borderBottomRightRadius: deep }
                  : { right: 0, borderTopLeftRadius: deep, borderBottomLeftRadius: deep }),
              },
        ]}
      />
    )),
  );
}

const dustColors = ['#d6cbb6', '#b7aa94', '#ece4d3'];

/** Out quickly, then it hangs in the air and sinks a little. */
function Dust({ speck, since }: { speck: Speck; since: SharedValue<number> }) {
  const { x, y, toX, toY, size, shade, wait, lasts } = speck;
  const style = useAnimatedStyle(() => {
    const share = since.get() < 0 ? 1 : Math.max(0, Math.min(1, (since.get() - wait) / lasts));
    const out = 1 - (1 - share) ** 3;
    return {
      opacity: share <= 0 || share >= 1 ? 0 : Math.min(1, share * 6, (1 - share) * 2.2),
      transform: [
        { translateX: x + (toX - x) * out },
        { translateY: y + (toY - y) * out + 12 * share * share },
      ],
    };
  });
  return (
    <Moving.View
      style={[
        {
          position: 'absolute',
          left: -size / 2,
          top: -size / 2,
          width: size,
          height: size,
          backgroundColor: dustColors[shade],
        },
        style,
      ]}
    />
  );
}

/** The days since something, worked out once so it can't change while the case moves. */
export function useDaysSince(instant: string | null): number | null {
  const [days] = useState(() =>
    instant === null ? null : Math.max(0, (Date.now() - Date.parse(instant)) / 864e5),
  );
  return days;
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', width: 0, height: 0 },
  shine: { flex: 1, borderWidth: 1.5, borderColor: 'rgba(255, 255, 255, 0.19)' },
  notch: { backgroundColor: '#0c0b0e', borderWidth: 1.5, borderColor: '#2b2a31' },
  ridge: { flex: 1, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.08)' },
  across: { position: 'absolute', left: 0, right: 0 },
  down: { position: 'absolute', top: 0, bottom: 0 },
  light: { backgroundColor: 'rgba(255, 255, 255, 0.17)' },
  shade: { backgroundColor: 'rgba(0, 0, 0, 0.36)' },
  dark: { backgroundColor: '#000000' },
  fromTop: { transformOrigin: 'top' },
  clip: {
    position: 'absolute',
    backgroundColor: '#4b4954',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
});
