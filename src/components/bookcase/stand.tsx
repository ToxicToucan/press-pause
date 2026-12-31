/**
 * The wooden stand with the console, wires and monitor. Where each part goes is in
 * src/domain/shelves/stand.ts.
 */

import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { ConsoleArt } from '@/domain/shelves/console-art';
import type { Rect } from '@/domain/shelves/into-console';
import {
  monitor,
  monitorOf,
  pieceOf,
  riser,
  standTop,
  wirePaths,
  type StandLayout,
} from '@/domain/shelves/stand';
import { isMotionReduced } from '@/state/haptics';
import { useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useWood } from './shelf-boards';
import { ConsolePicture, DotPicture } from './console-picture';
import { FlyAway } from './fly-away';
import { Art } from './box-front';
import { Cartridge } from './disc-and-cartridge';

/** In the window. The slot is where a game goes in, and the glass is that of the monitor. */
export type StandSpots = { console: Rect | null; slot: Rect | null; glass: Rect };
export type StandHandle = { find: () => Promise<StandSpots | null> };

type Props = {
  ref?: Ref<StandHandle>;
  layout: StandLayout;
  art: ConsoleArt | null;
  /** Of the game on the stand, or null without one. */
  title: string | null;
  /** Its cover, which fills the width it gets. */
  picture: ReactNode;
  /** It is in the console, and that is on. */
  isIn: boolean;
  isOn: boolean;
  isLidUp?: boolean;
  /** On the brass plate of the stand. */
  plate: string;
  onPlay: () => void;
  /** To choose a game while there is none. */
  onPick: () => void;
};

const still = { variant: 'small', maxFontSizeMultiplier: 1, accessible: false } as const;
const measured = (view: ComponentRef<typeof View> | null) =>
  new Promise<Rect | null>((done) => {
    if (!view) done(null);
    else view.measureInWindow((x, y, width, height) => done(width > 0 ? { x, y, width, height } : null));
  });

/** The wooden stand, the console and the monitor. The box itself belongs to the shelf, which stands it at `boxX`. */
export function Stand({
  ref,
  layout,
  art,
  title,
  picture,
  isIn,
  isOn,
  isLidUp = false,
  plate,
  onPlay,
  onPick,
}: Props) {
  const { colors } = useTheme();
  const machine = useRef<ComponentRef<typeof View>>(null);
  const glass = useRef<ComponentRef<typeof View>>(null);
  const { dot, consoleX, consoleWidth, consoleHeight, monitorX, standWidth, caseWidth, boxUp } = layout;
  // Lets the page ask where the slot and the screen are, so the box can fly to them.
  useImperativeHandle(
    ref,
    () => ({
      find: async () => {
        const [body, screen] = await Promise.all([measured(machine.current), measured(glass.current)]);
        if (!screen) return null;
        const goes = body && art?.goes;
        const slot = goes
          ? { x: body.x + goes.x * dot, y: body.y + goes.y * dot, width: goes.w * dot, height: goes.h * dot }
          : null;
        return { console: body, slot, glass: screen };
      },
    }),
    [art, dot],
  );
  const wires = useMemo(() => (art ? wirePaths(layout) : null), [art, layout]);
  // Something only burns in front of the player, not each time the page opens.
  const [wasOn, setWasOn] = useState(isOn);
  const [burns, setBurns] = useState(false);
  if (wasOn !== isOn) {
    setWasOn(isOn);
    setBurns(isOn);
  }
  // A cartridge that is in still sticks out at the top. It is drawn first, so the console is in front of
  // it.
  const piece = art && isIn ? pieceOf(art, dot, caseWidth) : null;
  const box = caseWidth * 1.34;
  return (
    <View pointerEvents="box-none" style={{ width: layout.width, height: layout.height }}>
      <Wood width={standWidth} dot={dot} plate={plate} />
      {art && (
        <View
          ref={machine}
          collapsable={false}
          style={[styles.low, { left: consoleX, width: consoleWidth, height: consoleHeight }]}>
          {piece && piece.stick > 0 && (
            <View
              style={{
                position: 'absolute',
                overflow: 'hidden',
                left: (art.goes.x + art.goes.w / 2) * dot - piece.width / 2,
                top: art.goes.y * dot - piece.stick,
                width: piece.width,
                height: piece.stick,
              }}>
              <Cartridge width={piece.width} height={piece.height} color={art.game.color}>
                {picture}
              </Cartridge>
            </View>
          )}
          <ConsolePicture
            art={art}
            width={consoleWidth}
            isOn={isOn}
            isIn={isIn}
            isLidUp={isLidUp}
            burns={burns}
          />
        </View>
      )}
      <View style={[styles.low, { left: monitorX }]}>
        <DotPicture paths={monitorOf(isOn)} wide={monitor.wide} high={monitor.high} dot={dot} />
        <View
          ref={glass}
          collapsable={false}
          style={[
            styles.glass,
            { left: monitor.glass.x * dot, top: monitor.glass.y * dot, borderRadius: dot * 2 },
          ]}>
          <Screen isOn={isOn} wide={monitor.glass.w * dot} high={monitor.glass.h * dot}>
            {picture}
          </Screen>
        </View>
      </View>
      {/* The wires between the console and the screen. */}
      {wires && (
        <DotPicture
          paths={wires.paths}
          wide={wires.wide}
          high={wires.high}
          dot={dot}
          style={[styles.low, { left: wires.x }]}
        />
      )}
      {art?.then?.flies && isIn && isOn && burns && !isLidUp && !isMotionReduced() && (
        <FlyAway art={art} dot={dot} left={consoleX} height={consoleHeight} />
      )}
      {/* One large button over all of it, or an empty place for a game when there is none. */}
      {title !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${title}`}
          onPress={onPlay}
          style={[styles.low, { left: art ? consoleX : monitorX, right: 0, height: monitor.high * dot }]}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pick a game to play"
          onPress={onPick}
          style={[
            styles.empty,
            {
              left: (standWidth - caseWidth) / 2,
              bottom: boxUp,
              width: caseWidth,
              height: box * 0.86,
              borderColor: colors.line,
            },
          ]}>
          <AppText {...still} style={{ color: colors.onBackground, textAlign: 'center' }}>
            Drop a game here, or tap
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** The stand itself. */
function Wood({ width, dot, plate }: { width: number; dot: number; plate: string }) {
  const wood = useWood();
  return (
    <View pointerEvents="none" style={[styles.low, { left: 0, width }]}>
      <View
        style={{
          height: standTop * dot,
          marginHorizontal: dot * 2,
          backgroundColor: wood.top,
          borderTopWidth: 1,
          borderBottomWidth: 1,
          borderTopColor: wood.edge,
          borderBottomColor: wood.light,
        }}
      />
      <View
        style={[styles.riser, { height: riser * dot, backgroundColor: wood.front, borderColor: wood.edge }]}>
        <View
          style={[styles.grain, { top: dot * 3, left: '8%', width: '30%', backgroundColor: wood.grain }]}
        />
        <View
          style={[styles.grain, { top: dot * 9, left: '62%', width: '28%', backgroundColor: wood.grain }]}
        />
        <View style={styles.plate}>
          <AppText {...still} accessible numberOfLines={1} style={styles.words}>
            {plate}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** The cover on the glass. It opens from a bright line in the middle, as old ones did. */
function Screen({
  isOn,
  wide,
  high,
  children,
}: {
  isOn: boolean;
  wide: number;
  high: number;
  children: ReactNode;
}) {
  const lit = useSharedValue(isOn ? 1 : 0);
  useEffect(() => {
    const goal = isOn ? 1 : 0;
    if (lit.get() !== goal)
      lit.set(isMotionReduced() ? goal : withTiming(goal, { duration: isOn ? 180 : 130 }));
  }, [isOn, lit]);
  const opens = useAnimatedStyle(() => {
    const now = lit.get();
    return { opacity: now > 0 ? 1 : 0, transform: [{ scaleY: Math.max(0.03, now) }] };
  });
  const bright = useAnimatedStyle(() => ({ opacity: 1 - lit.get() }));
  return (
    <View style={{ width: wide, height: high }}>
      <Moving.View style={opens}>
        <Art wide={wide} high={high}>
          {children}
        </Art>
        <Moving.View style={[StyleSheet.absoluteFill, styles.bright, bright]} />
      </Moving.View>
      <View style={[styles.shine, { width: wide * 0.5, height: high * 0.12 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  low: { position: 'absolute', bottom: 0 },
  riser: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  grain: { position: 'absolute', height: 1 },
  plate: {
    maxWidth: '100%',
    paddingHorizontal: 4,
    backgroundColor: '#d8b45c',
    borderWidth: 1,
    borderColor: '#7a5f24',
  },
  words: { color: '#2a2010', lineHeight: 16 },
  glass: { position: 'absolute', overflow: 'hidden', backgroundColor: '#10150f' },
  bright: { backgroundColor: '#f4fff0' },
  shine: {
    position: 'absolute',
    left: 3,
    top: 3,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  empty: {
    position: 'absolute',
    borderWidth: 2,
    borderStyle: 'dashed',
    padding: 6,
    justifyContent: 'center',
  },
});
