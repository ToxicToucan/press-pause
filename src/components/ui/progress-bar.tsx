/** How far along something is, in blocks. */

import { StyleSheet, View } from 'react-native';

import { borderWidth, useStyles, type Theme } from '@/theme';

/** Filled in blocks, like an old installer. The number is always written next to it. */
export function ProgressBar({ fraction }: { fraction: number }) {
  const styles = useStyles(makeStyles);
  const blocks = 20;
  // Never looks full or empty unless it is.
  const filled =
    fraction >= 1
      ? blocks
      : fraction <= 0
        ? 0
        : Math.min(blocks - 1, Math.max(1, Math.round(fraction * blocks)));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.bar}>
      {Array.from({ length: blocks }, (_, index) => (
        <View key={index} style={[styles.block, index < filled && styles.filled]} />
      ))}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      gap: 2,
      height: 16,
      padding: 2,
      borderWidth,
      borderColor: colors.boxLine,
      backgroundColor: colors.box,
    },
    block: { flex: 1 },
    filled: { backgroundColor: colors.accent },
  });
