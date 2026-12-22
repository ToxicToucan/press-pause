import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';

import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, maxReadingWidth, useScreenInsets } from '@/theme/layout';

/**
 * `wide` lets the content use the whole screen on an open iPhone Duo or iPad.
 * `banner` runs from edge to edge above it, behind the clock.
 */
export function Screen({
  children,
  wide,
  banner,
  onScroll,
}: PropsWithChildren<{ wide?: boolean; banner?: ReactNode; onScroll?: ScrollViewProps['onScroll'] }>) {
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.grow}
      onScroll={onScroll}
      scrollEventThrottle={32}
      // The number keys have no Done, so pulling the page down puts them away.
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled">
      {banner}
      <View
        style={[
          styles.content,
          {
            maxWidth: wide ? maxContentWidth : maxReadingWidth,
            paddingTop: banner ? space.lg : insets.top + space.md,
            paddingBottom: insets.bottom + space.lg,
            paddingLeft: space.lg + insets.left,
            paddingRight: space.lg + insets.right,
          },
        ]}>
        {children}
      </View>
    </ScrollView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    grow: { flexGrow: 1 },
    content: { flexGrow: 1, width: '100%', alignSelf: 'center', gap: 18 },
  });
