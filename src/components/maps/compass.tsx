/** Turns a map, and says where north is. */

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { describeNorth } from '@/domain/maps/map';
import { buzz } from '@/state/haptics';
import { borderWidth, keyDepth, keyDown, keyUp, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { holdMs } from '@/components/touch/motion';
import { Menu } from '@/components/ui/menu';

/** On a grid of 11 by 13: an N, and a needle under it with its dark half to the south. */
const letter = 'M3 0h1v1h1v1h1v1h1v-3h1v5h-1v-1h-1v-1h-1v-1h-1v3h-1z';
const north = 'M5 6h1v1h1v2h1v1h-5v-1h1v-2h1z';
const south = 'M3 10h5v1h-1v1h-1v1h-1v-1h-1v-1h-1z';

type CompassProps = {
  /** Where north is on the screen. */
  degrees: number;
  onPress: () => void;
  onHold: () => void;
};

/** Points north, also while the map is turned. A tap turns the map until north is up. */
export function Compass({ degrees, onPress, onHold }: CompassProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Compass. ${describeNorth(degrees)}`}
      accessibilityHint={
        degrees === 0 ? 'Says where north is on this map' : 'Turns the map until north is up'
      }
      accessibilityActions={[{ name: 'north', label: 'Set north' }]}
      onAccessibilityAction={onHold}
      onPress={onPress}
      delayLongPress={holdMs}
      onLongPress={() => {
        buzz('hold');
        onHold();
      }}
      style={({ pressed }) => [styles.compass, pressed && { opacity: 0.7 }]}>
      <View style={{ transform: [{ rotate: `${degrees}deg` }] }}>
        <Svg width={28} height={33} viewBox="0 0 11 13">
          {/* Goes around with the needle, and stays upright to read. */}
          <G transform={`rotate(${-degrees} 5.5 2.5)`}>
            <Path d={letter} fill={colors.text} />
          </G>
          <Path d={north} fill={colors.accent} />
          <Path d={south} fill={colors.textMuted} />
        </Svg>
      </View>
    </Pressable>
  );
}

/** On a grid of 11 by 9: most of a circle, with the tip of an arrow at its end. */
const turnRight =
  'M3 0h4v1h-4zM2 1h1v1h-1zM7 1h1v1h-1zM9 0h1v4h-4v-1h1v-1h1v-1h1zM1 2h1v4h-1zM2 6h1v1h-1zM3 7h4v1h-4zM7 6h1v1h-1z';

/** Turn the map a quarter, so its squares stay straight. */
export function TurnButtons({ onLeft, onRight }: { onLeft: () => void; onRight: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const button = (label: string, onPress: () => void, isLeft: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.turn, pressed && styles.pressed]}>
      <View style={isLeft && { transform: [{ scaleX: -1 }] }}>
        <Svg width={22} height={18} viewBox="0 0 11 9">
          <Path d={turnRight} fill={colors.onSurfaceRaised} />
        </Svg>
      </View>
    </Pressable>
  );
  return (
    <>
      {button('Turn the map left', onLeft, true)}
      {button('Turn the map right', onRight, false)}
    </>
  );
}

type NorthProps = {
  /** Where north is on the screen now. */
  now: number;
  onPick: (degrees: number) => void;
  onClose: () => void;
};

/** As the directions lie around a compass. */
const around = [315, 0, 45, 270, null, 90, 225, 180, 135];

/** Says where north is, for a map that wasn't drawn with it on top. */
export function NorthMenu({ now, onPick, onClose }: NorthProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Menu title="Where is north?" onClose={onClose}>
      <AppText variant="small">
        On the map as you see it now. Then a tap on the compass brings it to the top.
      </AppText>
      <View accessibilityRole="radiogroup" style={styles.around}>
        {around.map((degrees) =>
          degrees === null ? (
            <View key="middle" style={styles.direction} />
          ) : (
            <Pressable
              key={degrees}
              accessibilityRole="radio"
              accessibilityLabel={describeNorth(degrees)}
              accessibilityState={{ checked: degrees === now }}
              aria-checked={degrees === now}
              onPress={() => {
                onClose();
                onPick(degrees);
              }}
              style={[
                styles.direction,
                styles.framed,
                degrees === now && { backgroundColor: colors.selected },
              ]}>
              <View style={{ transform: [{ rotate: `${degrees}deg` }] }}>
                <Svg width={30} height={24} viewBox="3 6 5 4">
                  <Path d={north} fill={degrees === now ? colors.onSelected : colors.text} />
                </Svg>
              </View>
            </Pressable>
          ),
        )}
      </View>
    </Menu>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors } = theme;
  return StyleSheet.create({
    compass: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    turn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: colors.surfaceRaised,
    },
    pressed: { transform: [{ translateX: 2 }, { translateY: 2 }], ...keyDown(theme, keyDepth) },
    around: { flexDirection: 'row', flexWrap: 'wrap', width: 3 * 56, alignSelf: 'center' },
    direction: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
    framed: { borderWidth, borderColor: colors.line },
  });
};
