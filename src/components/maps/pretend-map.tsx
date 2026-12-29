/** A drawn map that stands there until there is a real one. */

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';

type Dash = [x: number, y: number, width: number];
const lines = (dashes: Dash[]) => dashes.map(([x, y, width]) => `M${x} ${y}h${width}v1h-${width}z`).join('');

/** On a grid of 53 by 23. */
const size = { width: 53, height: 23 };
const islands = lines([
  [6, 5, 10],
  [4, 6, 16],
  [4, 7, 18],
  [5, 8, 17],
  [7, 9, 13],
  [28, 3, 12],
  [26, 4, 18],
  [27, 5, 19],
  [29, 6, 16],
  [31, 7, 9],
  [30, 13, 16],
  [28, 14, 20],
  [29, 15, 17],
  [33, 16, 9],
  [9, 15, 9],
  [7, 16, 13],
  [8, 17, 10],
]);
const trail = lines([
  [9, 6, 2],
  [12, 7, 2],
  [15, 8, 2],
  [18, 9, 2],
  [21, 10, 2],
  [24, 10, 2],
  [27, 10, 2],
  [30, 10, 2],
  [33, 9, 2],
  [36, 9, 2],
]);
const cross = lines(
  [-2, -1, 0, 1, 2].flatMap((by): Dash[] => [
    [42 + by, 8 + by, 1],
    [42 + by, 8 - by, 1],
  ]),
);

/** A treasure map that belongs to no game. The dashed edge and the words say it isn't real. */
export function PretendArt() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.frame}>
      <Svg
        width="100%"
        style={{ aspectRatio: size.width / size.height }}
        viewBox={`0 0 ${size.width} ${size.height}`}>
        <Path d={islands} fill={colors.textMuted} fillOpacity={0.35} />
        <Path d={trail} fill={colors.textMuted} />
        <Path d={cross} fill={colors.accent} />
      </Svg>
      <View style={styles.words}>
        <AppText variant="small">No map yet</AppText>
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    frame: {
      width: '100%',
      // On an open phone it stays the size of a picture.
      maxWidth: 420,
      alignSelf: 'center',
      borderWidth,
      borderStyle: 'dashed',
      borderColor: colors.textMuted,
      backgroundColor: colors.background,
    },
    words: {
      position: 'absolute',
      bottom: space.sm,
      alignSelf: 'center',
      paddingHorizontal: space.md,
      backgroundColor: colors.surface,
    },
  });
