/** A square button with a drawing in place of words. */

import { Pressable, StyleSheet } from 'react-native';

import {
  borderWidth,
  keyDepth,
  keyDown,
  keyOff,
  keyUp,
  space,
  useStyles,
  useTheme,
  type Theme,
} from '@/theme';
import { TabGlyph } from '@/components/tabs/tab-box';
import type { TabIcon } from '@/components/tabs/tab-icons';

import { AppText } from './app-text';

type Props = {
  icon: TabIcon;
  label: string;
  hint?: string;
  /** A letter or two beside the drawing. */
  note?: string;
  noteFirst?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** A small button with only a drawing. `label` is for VoiceOver. */
export function IconButton({ icon, label, hint, note, noteFirst, disabled, onPress }: Props) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const words = note && (
    <AppText variant="control" tone={disabled ? 'textMuted' : 'onSurfaceRaised'}>
      {note}
    </AppText>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        note !== undefined && styles.wide,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      {noteFirst && words}
      <TabGlyph name={icon} color={colors[disabled ? 'textMuted' : 'onSurfaceRaised']} />
      {!noteFirst && words}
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
    wide: { width: 'auto', flexDirection: 'row', gap: space.sm, paddingHorizontal: space.sm },
    disabled: keyOff(theme),
    pressed: { opacity: 0.6, ...keyDown(theme, keyDepth) },
  });
