/** One voice in a list. */

import { Pressable, StyleSheet, View } from 'react-native';

import { buzz } from '@/state/haptics';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';

type RowProps = { name: string; about?: string; selected: boolean; onPress: () => void };

/** A voice that can be picked. */
export function VoiceRow({ name, about, selected, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={about ? `${name}, ${about}` : name}
      accessibilityHint="Picks it and plays a sample"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={() => {
        buzz('pick');
        onPress();
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.name}>
        <AppText bold={selected}>{name}</AppText>
        {about && <AppText variant="small">{about}</AppText>}
      </View>
      {selected && <AppText variant="small">In use</AppText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
  pressed: { opacity: 0.6 },
});

/** A voice that isn't on the phone yet. */
export function SampleRow({ name, about, onPress }: Omit<RowProps, 'selected'>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Hear ${name}, ${about}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.name}>
        <AppText>{name}</AppText>
        <AppText variant="small">{about}</AppText>
      </View>
      <AppText variant="small">Hear</AppText>
    </Pressable>
  );
}
