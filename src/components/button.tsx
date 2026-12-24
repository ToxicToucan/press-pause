import type { ReactNode } from 'react';
import { StyleSheet, Pressable, View, type PressableProps } from 'react-native';

import {
  borderWidth,
  edges,
  keyDepth,
  keyDown,
  keyUp,
  space,
  useStyles,
  useTheme,
  type Theme,
} from '@/theme';

import { AppText } from './app-text';
import { useHold } from './box-context';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** `outline` is for a main action beside another one that is filled in. */
  kind?: 'primary' | 'outline' | 'quiet';
  /** Small words under the label. */
  detail?: string;
  /** For a few buttons side by side. */
  small?: boolean;
  /** As high as a button with `detail`, to sit beside one. */
  tall?: boolean;
  /** Drawn before the label, in the same color. */
  icon?: (color: string) => ReactNode;
};

export function Button({ label, kind = 'primary', detail, small, tall, icon, disabled, ...rest }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const hold = useHold();
  const tone = kind === 'primary' ? 'onAccent' : 'onSurfaceRaised';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onLongPress={hold}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        styles[kind],
        small && styles.small,
        (tall || detail) && styles.tall,
        disabled && styles.dimmed,
        pressed && styles.pressed,
      ]}>
      {icon?.(colors[tone])}
      <View style={styles.words}>
        <AppText variant="control" tone={tone} style={[styles.label, small && styles.smallLabel]}>
          {label}
        </AppText>
        {detail && (
          <AppText variant="small" tone={tone} style={styles.label}>
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      minHeight: 46,
      minWidth: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      ...keyUp(theme, keyDepth),
      flexDirection: 'row',
      gap: space.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primary: { backgroundColor: theme.colors.accent },
    outline: { backgroundColor: theme.colors.surface, borderColor: theme.colors.accent },
    quiet: { backgroundColor: theme.colors.surfaceRaised },
    dimmed: { opacity: 0.55 },
    // Goes in like a key on an old computer.
    pressed: {
      opacity: 0.8,
      transform: [{ translateX: 2 }, { translateY: 2 }],
      ...(theme.bevel && edges(theme, 'sunken', theme.colors.line)),
      ...keyDown(theme, keyDepth),
    },
    tall: { minHeight: 62 },
    small: { paddingHorizontal: space.sm },
    smallLabel: { fontSize: 15 },
    words: { flexShrink: 1 },
    label: { textAlign: 'center', fontVariant: ['tabular-nums'] },
  });
