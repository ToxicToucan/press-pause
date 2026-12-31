/** A box for one emoji. */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { readEmoji } from '@/domain/games/own-tab';
import { buzz } from '@/state/haptics';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { isDrawn, PixelEmoji } from '@/components/ui/pixel-emoji';

import { Field } from './field';

type Props = {
  label: string;
  value: string;
  suggestions: readonly string[];
  onChange: (emoji: string) => void;
};

/** Picks one emoji, typed or tapped. */
export function EmojiField({ label, value, suggestions, onChange }: Props) {
  const { colors, dark } = useTheme();
  const styles = useStyles(makeStyles);
  const [unknown, setUnknown] = useState(false);
  // A color that is easy to see on this theme.
  const tint = dark ? colors.mainTitle : colors.accent;
  const pick = (emoji: string) => {
    setUnknown(false);
    onChange(emoji);
  };
  return (
    <>
      <View style={styles.emoji}>
        <View style={styles.preview}>
          <PixelEmoji emoji={value} color={tint} size={44} />
        </View>
        <View style={styles.typed}>
          <Field
            label={label}
            mic={false}
            value={value}
            onChangeText={(text) => {
              if (!text.trim()) return;
              const next = readEmoji(text, isDrawn);
              if (next) pick(next);
              else setUnknown(true);
            }}
          />
        </View>
      </View>
      <AppText variant="small" accessibilityLiveRegion="polite">
        {unknown
          ? 'That one has no pixel version. Try another emoji.'
          : 'Type any emoji from your keyboard, or tap one below. It takes the color of your theme.'}
      </AppText>
      <View style={styles.grid}>
        {suggestions.map((other) => (
          <Pressable
            key={other}
            accessibilityRole="radio"
            accessibilityState={{ checked: other === value }}
            aria-checked={other === value}
            accessibilityLabel={other}
            onPress={() => {
              buzz('pick');
              pick(other);
            }}
            style={({ pressed }) => [
              styles.choice,
              other === value && styles.picked,
              pressed && styles.pressed,
            ]}>
            <PixelEmoji emoji={other} color={other === value ? tint : colors.onSurfaceRaised} />
          </Pressable>
        ))}
      </View>
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    emoji: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
    preview: {
      width: 60,
      height: 60,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.accent,
      backgroundColor: colors.background,
    },
    typed: { flex: 1 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
    choice: {
      minWidth: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surfaceRaised,
    },
    picked: { borderColor: colors.accent, backgroundColor: colors.surface },
    pressed: { opacity: 0.6 },
  });
