/** One voice in a list. */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { buzz } from '@/state/haptics';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';

type RowProps = {
  name: string;
  about?: string;
  /** What VoiceOver says of it, where that isn't the name and `about`. */
  label?: string;
  hint?: string;
  selected: boolean;
  /** Buttons at the end of the row. */
  children?: ReactNode;
  onPress: () => void;
};

/** A voice that can be picked. */
export function VoiceRow({ name, about, label, hint, selected, children, onPress }: RowProps) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={label ?? (about ? `${name}, ${about}` : name)}
        accessibilityHint={hint ?? 'Picks it and plays a sample'}
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        onPress={() => {
          buzz('pick');
          onPress();
        }}
        style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
        <View style={styles.name}>
          <AppText bold={selected}>{name}</AppText>
          {about && <AppText variant="small">{about}</AppText>}
        </View>
        {selected && <AppText variant="small">In use</AppText>}
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Room above and below, so the buttons of two rows never touch.
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  pick: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
  pressed: { opacity: 0.6 },
});
