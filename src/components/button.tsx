import { StyleSheet, Pressable, type PressableProps } from 'react-native';

import { borderWidth, edges, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  kind?: 'primary' | 'quiet';
  /** For a few buttons side by side. */
  small?: boolean;
};

export function Button({ label, kind = 'primary', small, disabled, ...rest }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        styles[kind],
        small && styles.small,
        (pressed || disabled) && styles.dimmed,
      ]}>
      <AppText
        variant="control"
        tone={kind === 'primary' ? 'onAccent' : 'onSurfaceRaised'}
        style={[styles.label, small && styles.smallLabel]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      minHeight: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      ...edges(theme, 'raised', theme.colors.line),
      alignItems: 'center',
      justifyContent: 'center',
    },
    primary: { backgroundColor: theme.colors.accent },
    quiet: { backgroundColor: theme.colors.surfaceRaised },
    dimmed: { opacity: 0.55 },
    small: { paddingHorizontal: space.sm },
    smallLabel: { fontSize: 15 },
    label: { textAlign: 'center' },
  });
