/** Switches between the floors of a map. */

import { StyleSheet, View } from 'react-native';

import { nameFloor, sayFloor } from '@/domain/maps/floors';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Chip, SideChips } from '@/components/ui/chip';
import { floorInk } from './floor-ink';

type Props = {
  floors: number[];
  /** Null while all of them show. */
  picked: number | null;
  onPick: (floor: number | null) => void;
  /** Something is drawn, and that goes on one floor. */
  onlyOne?: boolean;
};

/** The floors of a map, as the buttons in an elevator. Nothing for a map with one. */
export function FloorRow({ floors, picked, onPick, onlyOne = false }: Props) {
  const { colors } = useTheme();
  if (floors.length < 2) return null;
  return (
    <View style={styles.row}>
      <AppText variant="small">Floor</AppText>
      <View style={styles.chips}>
        <SideChips accessibilityRole="radiogroup">
          {!onlyOne && (
            <Chip
              role="radio"
              label="All"
              accessibilityLabel="All floors"
              selected={picked === null}
              onPress={() => onPick(null)}
            />
          )}
          {floors.map((floor) => (
            <Chip
              key={floor}
              role="radio"
              label={nameFloor(floor)}
              accessibilityLabel={sayFloor(floor)}
              selected={picked === floor}
              onPress={() => onPick(floor)}
              mark={<View style={[styles.mark, { backgroundColor: floorInk(floor, colors.accent) }]} />}
            />
          ))}
        </SideChips>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.md },
  chips: { flex: 1, paddingVertical: space.sm },
  mark: { width: 10, height: 10 },
});
