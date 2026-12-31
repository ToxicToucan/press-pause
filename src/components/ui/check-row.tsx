/** A box to tick, alone or in front of words. */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { buzz } from '@/state/haptics';
import { play } from '@/state/sounds';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { Pop, useOptimisticTick } from '@/components/touch/motion';

import { AppText } from './app-text';
import type { MenuItem } from './menu';

/** Only the box, for rows that are pressed as a whole. */
export function CheckBox({ checked }: { checked: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <Pop value={checked}>
      <View style={styles.box}>{checked && <View style={styles.mark} />}</View>
    </Pop>
  );
}

/** A box to tick in front of something that does more than that itself. */
export function Check({
  done: saved,
  label,
  actions,
  onPress,
  onHold,
}: {
  done: boolean;
  label: string;
  /** What VoiceOver can do with it besides ticking. */
  actions?: MenuItem[];
  onPress: () => void;
  onHold?: () => void;
}) {
  const [done, tick] = useOptimisticTick(saved);
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      aria-checked={done}
      accessibilityLabel={label}
      accessibilityActions={actions?.map((action) => ({ name: action.label, label: action.label }))}
      onAccessibilityAction={({ nativeEvent }) =>
        actions?.find((action) => action.label === nativeEvent.actionName)?.onPress()
      }
      onPress={() => {
        if (!done) {
          buzz('tick');
          play('tick');
        }
        tick();
        onPress();
      }}
      onLongPress={onHold}
      style={styles.check}>
      <CheckBox checked={done} />
    </Pressable>
  );
}

/** A line in a list where any number can be picked. */
export function CheckRow({
  label,
  about,
  isLast,
  picture,
  onPress,
  onHold,
  ...saved
}: {
  label: string;
  about?: string;
  checked: boolean;
  /** Ticking it finishes the whole list, which feels like more. */
  isLast?: boolean;
  /** Drawn after the words. */
  picture?: ReactNode;
  onPress: () => void;
  /** Opens what else can be done with it. */
  onHold?: () => void;
}) {
  const [checked, tick] = useOptimisticTick(saved.checked);
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={about ? `${label}, ${about}` : label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={() => {
        if (!checked) {
          buzz(isLast ? 'done' : 'tick');
          play('tick');
        }
        tick();
        onPress();
      }}
      onLongPress={onHold}
      accessibilityActions={onHold && [{ name: 'more', label: 'More' }]}
      onAccessibilityAction={onHold}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <CheckBox checked={checked} />
      <View style={styles.label}>
        <AppText>{label}</AppText>
        {about && <AppText variant="small">{about}</AppText>}
      </View>
      {picture}
    </Pressable>
  );
}

/** The room in front of a line, also where it holds an icon instead. */
export const checkArea = { width: 44, minHeight: 48, paddingTop: 11 } as const;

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
    check: checkArea,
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
