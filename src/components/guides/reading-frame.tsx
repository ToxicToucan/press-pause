/** The room around a guide on the whole page: what is on top of it, and what the clock and the edges need. */

import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

/** `header` is left out in the small window of the Guides box, which has a frame of its own. */
export function ReadingFrame({ header, children }: PropsWithChildren<{ header?: ReactNode }>) {
  const { colors } = useTheme();
  const { top, bottom, left, right } = useScreenInsets();
  if (!header) return children;
  return (
    <View
      style={[
        styles.fill,
        { backgroundColor: colors.background },
        { paddingTop: top, paddingBottom: bottom, paddingLeft: left, paddingRight: right },
      ]}>
      {header}
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
