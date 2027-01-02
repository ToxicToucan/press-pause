/** The button used everywhere. */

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
import { useHold } from '@/components/page/box-context';
import { badgeOverhang } from '@/components/session/timer-badge';

import { AppText } from './app-text';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  /** Empty for a drawing alone. Then it needs an `accessibilityLabel`. */
  label: string;
  /** `outline` is for a main action beside another one that is filled in. */
  kind?: 'primary' | 'outline' | 'quiet';
  /** For a few buttons side by side. */
  small?: boolean;
  /** For the one thing a page is there for. */
  tall?: boolean;
  /** A larger picture over the label, for a few buttons side by side. */
  over?: ReactNode;
  /** As high as the one beside it, whose label may need two lines. */
  fills?: boolean;
  /** Drawn before the label, in the same color. */
  icon?: (color: string) => ReactNode;
  /** Sits over the top left corner and moves with the button. */
  badge?: ReactNode;
  /** How far large text may make the label grow, for a row that has to stay one row. */
  largest?: number;
};

/** The button of the app. `kind` says how much it stands out, and `small` is for those inside a list. */
export function Button({
  label,
  kind = 'primary',
  small,
  tall,
  fills,
  over,
  icon,
  badge,
  largest,
  disabled,
  ...rest
}: Props) {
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
        tall && styles.tall,
        fills && styles.fills,
        over !== undefined && styles.stacked,
        disabled && styles.dimmed,
        pressed && styles.pressed,
      ]}>
      {over}
      {icon?.(colors[tone])}
      {label !== '' && (
        <AppText
          variant="control"
          tone={tone}
          // Left out, AppText has its own limit.
          {...(largest && { maxFontSizeMultiplier: largest })}
          style={[styles.label, small && styles.smallLabel, tall && styles.tallLabel]}>
          {label}
        </AppText>
      )}
      {badge && (
        <View pointerEvents="none" style={styles.badge}>
          {badge}
        </View>
      )}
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
    badge: { position: 'absolute', top: -badgeOverhang, left: -badgeOverhang },
    small: { paddingHorizontal: space.sm },
    smallLabel: { fontSize: 15 },
    tall: { minHeight: 60 },
    fills: { flexGrow: 1 },
    stacked: { flexDirection: 'column', gap: space.xs, paddingHorizontal: space.sm },
    tallLabel: { fontSize: 22, lineHeight: 28 },
    label: { textAlign: 'center', flexShrink: 1, fontVariant: ['tabular-nums'] },
  });
