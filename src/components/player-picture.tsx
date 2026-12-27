import { useMemo, useState, type PropsWithChildren } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { levelFor, type Look } from '@/domain/player';
import { across, down, inInks, paint, withRim, type Pose } from '@/domain/player-art';
import { usePlayerOn, usePlayerRecord } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

/** Whole pixels for each dot keep the edges sharp. */
const sharp = (dot: number) => Math.max(1, Math.round(dot * PixelRatio.get())) / PixelRatio.get();

/** Dots of one color side by side become one bar. */
function pathsOf(cells: (string | null)[][]): [color: string, path: string][] {
  const paths = new Map<string, string>();
  cells.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = row[x];
      if (!color) continue;
      const from = x;
      while (row[x + 1] === color) x++;
      const width = x + 1 - from;
      paths.set(color, `${paths.get(color) ?? ''}M${from} ${y}h${width}v1h-${width}z`);
    }
  });
  return [...paths];
}

type PictureProps = {
  /** The player's own when left out. */
  look?: Look;
  pose?: Pose;
  /** How large one dot is. */
  dot?: number;
};

/** The pixel player. Only something to look at: what matters is always said in words next to it. */
export function PlayerPicture({ look: given, pose = 'stand', dot = 3 }: PictureProps) {
  const { colors, covers, dark, inks } = useTheme();
  const saved = usePlayerRecord()?.look;
  const look = given ?? saved;
  const rim = dark ? colors.panelLine : colors.surface;
  const paths = useMemo(() => {
    if (!look) return [];
    const cells = paint(look, pose);
    return pathsOf(withRim(inks ? inInks(cells, covers.light, inks) : cells, rim));
  }, [look, pose, inks, covers, rim]);
  const size = sharp(dot);
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={(across + 2) * size} height={(down + 2) * size} viewBox={`0 0 ${across + 2} ${down + 2}`}>
        {paths.map(([color, path]) => (
          <Path key={color} fill={color} d={path} />
        ))}
      </Svg>
    </View>
  );
}

const roomHeight = 210;
const block = 7;
const floor = 6;

/** Where the player lives: a wall, a floor, a window and a plant in the theme's colors. */
export function PlayerRoom() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const wide = Math.ceil(width / block);
  const tall = roomHeight / block;
  const ground = tall - floor;
  let tiles = '';
  for (let y = 0; y < floor; y += 2)
    for (let x = y % 4 ? 4 : 0; x < wide; x += 8) tiles += `M${x} ${ground + y}h4v2h-4z`;
  const plant = wide - 9;
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.room}>
      {wide > 0 && (
        <Svg width={wide * block} height={roomHeight} viewBox={`0 0 ${wide} ${tall}`} style={styles.behind}>
          <Rect y={ground} width={wide} height={floor} fill={colors.surfaceRaised} />
          <Path d={tiles} fill={colors.header} />
          <Rect y={ground - 1} width={wide} height={1} fill={colors.panelLine} />
          <Path d="M3 4h11v11h-11z" fill={colors.panelLine} />
          <Path d="M4 5h9v9h-9z" fill={colors.box} />
          <Path d="M9 6h2v2h-2z" fill={colors.unresolved} />
          <Path d="M4 12h2v-1h3v1h2v1h2v1h-9z" fill={colors.done} />
          <Path d="M8 4h1v11h-1z" fill={colors.panelLine} />
          <Path d={`M${plant} ${ground - 8}h2v2h1v-3h2v4h1v-2h1v3h-1v1h-5v-2h-1z`} fill={colors.done} />
          <Path d={`M${plant} ${ground - 3}h6v3h-1v2h-4v-2h-1z`} fill={colors.accent} />
        </Svg>
      )}
      <PlayerPicture />
    </View>
  );
}

/** One block for each game this level takes. `isFull` shows the level that was just finished. */
export function LevelBar({ count, isFull }: { count: number; isFull?: boolean }) {
  const styles = useStyles(makeStyles);
  const { into, of } = levelFor(isFull ? count - 1 : count);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.bar, isFull !== undefined && styles.slim]}>
      {Array.from({ length: of }, (_, index) => (
        <View key={index} style={[styles.block, (isFull || index < into) && styles.done]} />
      ))}
    </View>
  );
}

/**
 * Someone at the end of a page. They only get the room that is left over, so they never push or cover
 * anything, and stay away when it is too small or the player is turned off.
 */
export function Hangout({ children }: PropsWithChildren) {
  const isOn = usePlayerOn();
  const [height, setHeight] = useState(0);
  if (!isOn) return null;
  return (
    <View
      pointerEvents="none"
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={hangout.room}>
      {height >= (down + 2) * 3 && <View style={hangout.end}>{children}</View>}
    </View>
  );
}

const hangout = StyleSheet.create({
  room: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0, alignItems: 'center' },
  end: { position: 'absolute', bottom: 0 },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    room: {
      height: roomHeight,
      overflow: 'hidden',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingBottom: space.sm,
    },
    behind: { position: 'absolute', left: 0, bottom: 0 },
    bar: {
      flexDirection: 'row',
      gap: 3,
      height: 22,
      padding: 3,
      borderWidth,
      borderColor: colors.boxLine,
      backgroundColor: colors.box,
    },
    slim: { height: 14 },
    block: { flex: 1, backgroundColor: colors.surfaceRaised },
    done: { backgroundColor: colors.accent },
  });
