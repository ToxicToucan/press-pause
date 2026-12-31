/** A line that opens another page. */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { space } from '@/theme';
import { useHold } from '@/components/page/box-context';

import { AppText } from './app-text';

type Props = {
  label: string;
  about?: string | null;
  value?: string;
  depth?: number;
  /** What VoiceOver says instead of the words, when something else on the page already says those. */
  spoken?: string;
  /** Drawn before the words. */
  picture?: ReactNode;
  onPress: () => void;
};

/** One line that opens another page. */
export function LinkRow({ label, about, value, depth = 0, spoken, picture, onPress }: Props) {
  const hold = useHold();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken ?? [label, about, value].filter(Boolean).join(', ')}
      onPress={onPress}
      onLongPress={hold}
      style={({ pressed }) => [
        styles.row,
        { paddingLeft: Math.min(depth, 5) * space.lg },
        pressed && styles.pressed,
      ]}>
      {picture}
      <View style={styles.words}>
        <AppText numberOfLines={2}>{label}</AppText>
        {about ? (
          <AppText variant="small" numberOfLines={2}>
            {about}
          </AppText>
        ) : null}
      </View>
      <AppText variant="small">{value ? `${value} >` : '>'}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    paddingVertical: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  words: { flex: 1 },
  pressed: { opacity: 0.6 },
});
