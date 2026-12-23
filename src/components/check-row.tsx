import { Pressable, StyleSheet, View } from 'react-native';

import { buzz } from '@/state/feel';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Pop, useEarly } from './feel';

export function CheckBox({ checked }: { checked: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <Pop value={checked}>
      <View style={styles.box}>{checked && <View style={styles.mark} />}</View>
    </Pop>
  );
}

/** A line in a list where any number can be picked. */
export function CheckRow({
  label,
  about,
  isLast,
  onPress,
  ...saved
}: {
  label: string;
  about?: string;
  checked: boolean;
  /** Ticking it finishes the whole list, which feels like more. */
  isLast?: boolean;
  onPress: () => void;
}) {
  const [checked, tick] = useEarly(saved.checked);
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={about ? `${label}, ${about}` : label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={() => {
        if (!checked) buzz(isLast ? 'done' : 'tick');
        tick();
        onPress();
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <CheckBox checked={checked} />
      <View style={styles.label}>
        <AppText>{label}</AppText>
        {about && <AppText variant="small">{about}</AppText>}
      </View>
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    box: {
      width: 24,
      height: 24,
      padding: 4,
      borderWidth,
      borderColor: colors.text,
      backgroundColor: colors.box,
    },
    mark: { flex: 1, backgroundColor: colors.text },
    row: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.xs,
    },
    label: { flex: 1 },
    pressed: { opacity: 0.6 },
  });
