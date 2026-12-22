import { StyleSheet, Pressable, type PressableProps } from 'react-native';

import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  kind?: 'primary' | 'quiet';
};

export function Button({ label, kind = 'primary', disabled, ...rest }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [styles.button, styles[kind], (pressed || disabled) && styles.dimmed]}>
      <AppText variant="control" tone={kind === 'primary' ? 'onAccent' : 'text'} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const makeStyles = ({ colors, radius, controlBorderWidth }: Theme) =>
  StyleSheet.create({
    button: {
      minHeight: 46,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius,
      borderWidth: controlBorderWidth,
      borderColor: colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primary: { backgroundColor: colors.accent },
    quiet: { backgroundColor: colors.surfaceRaised },
    dimmed: { opacity: 0.55 },
    label: { textAlign: 'center' },
  });
