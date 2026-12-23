import { Pressable, StyleSheet } from 'react-native';

import { buzz } from '@/state/feel';
import { space } from '@/theme';

import { AppText } from './app-text';
import { CheckBox } from './check-row';

type Props = {
  label: string;
  hint?: string;
  /** Undefined while it loads. */
  on: boolean | undefined;
  onChange: (on: boolean) => void;
};

/** A setting that is on or off. */
export function SwitchRow({ label, hint, on, onChange }: Props) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => {
        buzz('tick');
        onChange(!on);
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <AppText style={styles.label}>{label}</AppText>
      {on !== undefined && <CheckBox checked={on} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { flex: 1 },
  pressed: { opacity: 0.6 },
});
