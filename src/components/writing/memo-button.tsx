/** The button that starts a voice memo. */

import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { canDictate } from '@/state/dictation';
import { borderWidth, keyDepth, keyDown, keyUp, useStyles, useTheme, type Theme } from '@/theme';

import { MicIcon } from './mic-icon';

/** Listens for a memo about this game straight away. What kind it is comes after. */
export const startMemo = (game: string) => router.push({ pathname: '/memo', params: { game } });

/** Just a microphone, beside other buttons. Nothing where the phone can't type up speech. */
export function MemoButton({ game, title }: { game: string; title: string }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  if (!canDictate) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Voice memo for ${title}`}
      onPress={() => startMemo(game)}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <MicIcon color={colors.onSurfaceRaised} />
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
    pressed: { opacity: 0.6, ...keyDown(theme, keyDepth) },
  });
