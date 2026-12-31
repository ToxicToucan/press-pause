/** A simple bar chart, with words beside each bar. */

import { Pressable, StyleSheet, View } from 'react-native';

import type { Bar } from '@/domain/games/numbers';
import { describePlayTime } from '@/domain/sessions/session';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = { bars: Bar[]; onPress?: (bar: Bar) => void };

/** Bars from one line on the left, all against the longest. Each has its time written beside it. */
export function BarList({ bars, onPress }: Props) {
  const styles = useStyles(makeStyles);
  // The longest bar fills the width, and the others are measured against it.
  const longest = Math.max(1, ...bars.map(({ minutes }) => minutes));
  return (
    <View>
      {bars.map((bar) => {
        const time = bar.minutes > 0 ? describePlayTime(bar.minutes) : 'None';
        const inside = (
          <>
            <View style={styles.words}>
              <AppText numberOfLines={2} style={styles.label}>
                {bar.label}
              </AppText>
              <AppText variant="small">{time}</AppText>
            </View>
            <View style={styles.track}>
              {bar.minutes > 0 && (
                <View style={[styles.bar, { width: `${(bar.minutes / longest) * 100}%` }]} />
              )}
            </View>
          </>
        );
        const label = `${bar.label}, ${time}`;
        return onPress ? (
          <Pressable
            key={bar.key}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onPress(bar)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            {inside}
          </Pressable>
        ) : (
          <View key={bar.key} accessible accessibilityLabel={label} style={styles.row}>
            {inside}
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: { minHeight: 44, justifyContent: 'center', gap: 2, paddingVertical: space.xs },
    pressed: { opacity: 0.6 },
    words: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
    label: { flex: 1 },
    track: { height: 10, borderLeftWidth: borderWidth, borderColor: colors.line },
    bar: { height: 10, minWidth: 2, backgroundColor: colors.accent },
  });
