import type { PropsWithChildren } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';

type Props = PropsWithChildren<{
  label: string;
  /** A short count or date on the right. */
  note?: string;
  /** One per screen at most: the panel that matters most. */
  main?: boolean;
}>;

export function Panel(props: Props) {
  return useTheme().panelStyle === 'window' ? <WindowPanel {...props} /> : <BorderPanel {...props} />;
}

function BorderPanel({ label, note, main, children }: Props) {
  const styles = useStyles(makeStyles);
  // The label sits on the border, so it has to move up as the text grows.
  const lift = 10 * useWindowDimensions().fontScale;
  return (
    <View
      style={[
        styles.frame,
        styles.body,
        main && styles.mainFrame,
        { marginTop: lift, paddingTop: lift + space.sm },
      ]}>
      <View style={[styles.labels, { top: -lift }]}>
        <AppText variant="label" numberOfLines={1} tone={main ? 'accent' : 'text'} style={styles.label}>
          {label}
        </AppText>
        {note ? (
          <AppText variant="small" numberOfLines={1} style={styles.label}>
            {note}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function WindowPanel({ label, note, main, children }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.window}>
      <View style={styles.shadow} />
      <View style={styles.frame}>
        <View style={[styles.titleBar, main && styles.mainTitleBar]}>
          {main && (
            <View style={styles.stripes}>
              {Array.from({ length: 24 }, (_, index) => (
                <View key={index} style={styles.stripe} />
              ))}
            </View>
          )}
          <AppText variant="label" numberOfLines={1} style={[styles.title, main && styles.mainTitle]}>
            {label}
          </AppText>
          {note ? (
            <AppText variant="small" numberOfLines={1} style={[styles.title, main && styles.mainTitle]}>
              {note}
            </AppText>
          ) : null}
        </View>
        <View style={[styles.body, styles.windowBody]}>{children}</View>
      </View>
    </View>
  );
}

const shadowOffset = 3;

const makeStyles = ({ colors, borderWidth, radius }: Theme) =>
  StyleSheet.create({
    frame: {
      borderWidth,
      borderColor: colors.line,
      borderRadius: radius,
      backgroundColor: colors.surface,
    },
    mainFrame: { borderColor: colors.accent },
    body: { paddingHorizontal: space.md, paddingBottom: space.md, gap: 10 },
    labels: {
      position: 'absolute',
      left: 10,
      right: 10,
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: space.sm,
    },
    label: { flexShrink: 1, paddingHorizontal: 6, backgroundColor: colors.background },

    window: { paddingRight: shadowOffset, paddingBottom: shadowOffset },
    shadow: {
      position: 'absolute',
      top: shadowOffset,
      left: shadowOffset,
      right: 0,
      bottom: 0,
      borderRadius: radius,
      backgroundColor: colors.line,
    },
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
      borderBottomColor: colors.line,
    },
    mainTitleBar: { backgroundColor: colors.surface },
    stripes: { position: 'absolute', top: 1, left: 0, right: 0, gap: 3 },
    stripe: { height: 1, backgroundColor: colors.textMuted },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: space.sm, backgroundColor: colors.surface },
    windowBody: { paddingTop: 12 },
  });
