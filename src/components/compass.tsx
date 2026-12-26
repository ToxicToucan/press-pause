import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { describeNorth } from '@/domain/map';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

/** On a grid of 11 by 13: an N, and a needle under it with its dark half to the south. */
const letter = 'M3 0h1v1h1v1h1v1h1v-3h1v5h-1v-1h-1v-1h-1v-1h-1v3h-1z';
const north = 'M5 6h1v1h1v2h1v1h-5v-1h1v-2h1z';
const south = 'M3 10h5v1h-1v1h-1v1h-1v-1h-1v-1h-1z';

/** Where north is on this map. Not every map has it at the top, so a tap turns it. */
export function Compass({ degrees, onTurn }: { degrees: number; onTurn: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Compass. ${describeNorth(degrees)}`}
      accessibilityHint="Turns it a little"
      onPress={onTurn}
      style={({ pressed }) => [styles.compass, pressed && { opacity: 0.7 }]}>
      <View style={{ transform: [{ rotate: `${degrees}deg` }] }}>
        <Svg width={28} height={33} viewBox="0 0 11 13">
          <Path d={letter} fill={colors.text} />
          <Path d={north} fill={colors.accent} />
          <Path d={south} fill={colors.textMuted} />
        </Svg>
      </View>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    compass: {
      position: 'absolute',
      left: space.sm,
      top: space.sm,
      zIndex: 2,
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
  });
