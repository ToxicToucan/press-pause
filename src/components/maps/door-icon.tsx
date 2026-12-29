/** Draws a door in its state. */

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { DoorState } from '@/domain/maps/stamps';
import { useTheme } from '@/theme';

import { doorInk, doorLooks } from './stamp-icons';

/** A door as it looks on the map, with the color and shape of its state. */
export function DoorIcon({ state }: { state: DoorState }) {
  const { colors } = useTheme();
  const { path, fill } = doorLooks[state];
  return (
    <View style={[styles.plate, { backgroundColor: fill ?? colors.surface, borderColor: colors.text }]}>
      <Svg width={22} height={20} viewBox="0 0 11 10">
        <Path d={path} fillRule="evenodd" fill={fill ? doorInk : colors.text} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { width: 32, height: 32, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
