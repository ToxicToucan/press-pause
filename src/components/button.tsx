import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { colors, radius, space } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  kind?: 'primary' | 'secondary';
};

export function Button({ label, kind = 'primary', disabled, ...rest }: Props) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: primary ? colors.accent : colors.surfaceRaised },
        (pressed || disabled) && styles.dimmed,
      ]}>
      <AppText tone={primary ? 'onAccent' : 'text'} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    paddingHorizontal: space.lg,
    paddingVertical: space.md - 2,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.6 },
  label: { fontWeight: '600', textAlign: 'center' },
});
