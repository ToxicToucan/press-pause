import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { borderWidth, shadowOffset, space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = PropsWithChildren<{
  label: string;
  /** A short count or date on the right. */
  note?: string;
  /** One per screen at most: the window that matters most. */
  main?: boolean;
}>;

/** A desktop window with a title bar. */
export function Panel({ label, note, main, children }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.outer}>
      <View style={styles.shadow} />
      <View style={[styles.window, main && styles.mainBorder]}>
        <View style={[styles.titleBar, main && [styles.mainBorder, styles.mainTitleBar]]}>
          {main && (
            // More stripes than fit, so large text still gets a full bar.
            <View style={styles.stripes}>
              {Array.from({ length: 24 }, (_, index) => (
                <View key={index} style={styles.stripe} />
              ))}
            </View>
          )}
          <AppText
            variant="label"
            tone={main ? 'mainTitle' : 'text'}
            numberOfLines={1}
            style={[styles.title, main && styles.mainTitle]}>
            {label}
          </AppText>
          {note ? (
            <AppText variant="small" tone="text" numberOfLines={1} style={[styles.title, main && styles.mainTitle]}>
              {note}
            </AppText>
          ) : null}
        </View>
        <View style={styles.body}>{children}</View>
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    outer: { paddingRight: shadowOffset, paddingBottom: shadowOffset },
    shadow: {
      position: 'absolute',
      top: shadowOffset,
      left: shadowOffset,
      right: 0,
      bottom: 0,
      backgroundColor: colors.shadow,
    },
    window: { borderWidth, borderColor: colors.line, backgroundColor: colors.surface },
    mainBorder: { borderColor: colors.mainLine },
    titleBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
      paddingHorizontal: 10,
      paddingVertical: space.xs,
      overflow: 'hidden',
      backgroundColor: colors.header,
      borderBottomWidth: borderWidth,
      borderColor: colors.line,
    },
    mainTitleBar: { backgroundColor: colors.surface },
    stripes: { position: 'absolute', top: 1, left: 0, right: 0, gap: 3 },
    stripe: { height: 1, backgroundColor: colors.mainStripe },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: space.sm, backgroundColor: colors.surface },
    body: { padding: 12, gap: 10 },
  });
