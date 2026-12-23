import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { borderWidth, edges, shadowOffset, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';

type Props = PropsWithChildren<{
  label: string;
  /** A short count or date on the right. */
  note?: string;
  /** One per screen at most: the window that matters most. */
  main?: boolean;
  /** Makes the title bar open and close it. What to show while closed is up to the caller. */
  fold?: { isOpen: boolean; onToggle: () => void };
}>;

/** A desktop window with a title bar. */
export function Panel({ label, note, main, fold, children }: Props) {
  const styles = useStyles(makeStyles);
  const { titleBar, bevel } = useTheme();
  const tone = main ? 'mainTitle' : 'onHeader';
  const Bar = fold ? Pressable : View;
  return (
    <View style={styles.outer}>
      {!bevel && <View style={styles.shadow} />}
      <View style={[styles.window, main && styles.mainBorder]}>
        <Bar
          {...(fold && {
            accessibilityRole: 'button',
            accessibilityState: { expanded: fold.isOpen },
            'aria-expanded': fold.isOpen,
            accessibilityLabel: note ? `${label}, ${note}` : label,
            onPress: fold.onToggle,
          })}
          style={[styles.titleBar, main && [styles.mainBorder, styles.mainTitleBar], fold && styles.foldBar]}>
          {main && titleBar === 'striped' && (
            // More stripes than fit, so large text still gets a full bar.
            <View style={styles.stripes}>
              {Array.from({ length: 24 }, (_, index) => (
                <View key={index} style={styles.stripe} />
              ))}
            </View>
          )}
          <AppText
            variant="label"
            tone={tone}
            numberOfLines={1}
            style={[styles.title, main && styles.mainTitle, fold && styles.foldTitle]}>
            {label}
          </AppText>
          {note ? (
            <AppText
              variant="small"
              tone={main && titleBar === 'striped' ? 'text' : tone}
              numberOfLines={1}
              style={[styles.title, main && styles.mainTitle]}>
              {note}
            </AppText>
          ) : null}
          {fold && (
            <AppText variant="label" tone={tone} style={main && styles.mainTitle}>
              {fold.isOpen ? '-' : '+'}
            </AppText>
          )}
        </Bar>
        <InsideWindow value={true}>
          <View style={styles.body}>{children}</View>
        </InsideWindow>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => {
  const { colors, bevel, titleBar } = theme;
  const mainFill = titleBar === 'solid' ? colors.mainStripe : colors.surface;
  return StyleSheet.create({
    outer: bevel ? {} : { paddingRight: shadowOffset, paddingBottom: shadowOffset },
    shadow: {
      position: 'absolute',
      top: shadowOffset,
      left: shadowOffset,
      right: 0,
      bottom: 0,
      backgroundColor: colors.shadow,
    },
    window: { borderWidth, ...edges(theme, 'raised', colors.line), backgroundColor: colors.surface },
    mainBorder: bevel ? {} : { borderColor: colors.mainLine },
    titleBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
      paddingHorizontal: 10,
      paddingVertical: space.xs,
      overflow: 'hidden',
      backgroundColor: colors.header,
      borderBottomWidth: bevel ? 0 : borderWidth,
      borderColor: colors.line,
    },
    mainTitleBar: { backgroundColor: mainFill },
    stripes: { position: 'absolute', top: 1, left: 0, right: 0, gap: 3 },
    stripe: { height: 1, backgroundColor: colors.mainStripe },
    // Tall enough to tap.
    foldBar: { minHeight: 44 },
    foldTitle: { marginRight: 'auto' },
    title: { flexShrink: 1 },
    mainTitle: { paddingHorizontal: titleBar === 'solid' ? 0 : space.sm, backgroundColor: mainFill },
    body: { padding: 12, gap: 10 },
  });
};
