import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';

import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, maxReadingWidth, useScreenInsets } from '@/theme/layout';

/**
 * `wide` lets the content use the whole screen on an open iPhone Duo or iPad.
 * `banner` runs from edge to edge above it, behind the clock.
 * `backdrop` stays put behind the page. `under` starts below the banner and scrolls with it.
 */
export function Screen({
  children,
  wide,
  banner,
  backdrop,
  under,
  onScroll,
}: PropsWithChildren<{
  wide?: boolean;
  banner?: ReactNode;
  backdrop?: ReactNode;
  under?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
}>) {
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const page = (
    <ScrollView
      style={backdrop ? styles.over : styles.fill}
      contentContainerStyle={styles.grow}
      onScroll={onScroll}
      scrollEventThrottle={32}
      // The number keys have no Done, so pulling the page down puts them away.
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled">
      {banner}
      <View style={styles.body}>
        {under}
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
      </View>
    </ScrollView>
  );
  if (!backdrop) return page;
  return (
    <View style={styles.fill}>
      {backdrop}
      {page}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    over: { flex: 1 },
    grow: { flexGrow: 1 },
    body: { flexGrow: 1, overflow: 'hidden' },
    content: { flexGrow: 1, width: '100%', alignSelf: 'center', gap: 18 },
  });
