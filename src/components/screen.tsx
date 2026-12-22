import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, maxReadingWidth, useLayout } from '@/theme/layout';

/** `wide` lets the content use the whole screen on an open iPhone Duo or iPad. */
export function Screen({ children, wide }: PropsWithChildren<{ wide?: boolean }>) {
  const insets = useSafeAreaInsets();
  const styles = useStyles(makeStyles);
  const { rail } = useLayout();
  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[
        styles.content,
        {
          maxWidth: wide ? maxContentWidth : maxReadingWidth,
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.lg,
          // The side tabs already cover the left inset.
          paddingLeft: space.lg + (rail ? 0 : insets.left),
          paddingRight: space.lg + insets.right,
        },
      ]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    content: { flexGrow: 1, width: '100%', alignSelf: 'center', gap: 18 },
  });
