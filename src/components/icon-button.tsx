import { Pressable, StyleSheet } from 'react-native';

import { borderWidth, keyDepth, keyDown, keyUp, useStyles, useTheme, type Theme } from '@/theme';

import { TabGlyph } from './tab-box';
import type { TabIcon } from './tab-icons';

type Props = { icon: TabIcon; label: string; hint?: string; disabled?: boolean; onPress: () => void };

/** A small button with only a drawing. `label` is for VoiceOver. */
export function IconButton({ icon, label, hint, disabled, onPress }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, disabled && styles.dimmed, pressed && styles.pressed]}>
      <TabGlyph name={icon} color={colors.onSurfaceRaised} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      width: 46,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: theme.colors.surfaceRaised,
    },
    dimmed: { opacity: 0.4 },
    pressed: { opacity: 0.6, ...keyDown(theme, keyDepth) },
  });
