import { TopTabs } from 'expo-router/js-top-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useLayout, useRailWidth } from '@/theme/layout';

import { AppText } from './app-text';

type Props = Parameters<NonNullable<ComponentProps<typeof TopTabs>['tabBar']>>[0];

/** Text only, with the current tab shown in reverse. Moves to the side on wide screens. */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: Props) {
  const styles = useStyles(makeStyles);
  const { rail, inClockStrip } = useLayout();
  const width = useRailWidth();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        rail && [styles.side, { width, [rail]: -width }],
        rail && (rail === 'left' ? { borderRightWidth: borderWidth } : { borderLeftWidth: borderWidth }),
        inClockStrip
          ? [styles.strip, { paddingBottom: insets.bottom + space.lg }]
          : rail
            ? [styles.rail, { paddingLeft: insets.left + space.sm, paddingTop: insets.top + space.md }]
            : [styles.bottom, { paddingBottom: Math.max(insets.bottom, space.sm) }],
      ]}>
      {state.routes.map((route, index) => {
        const selected = state.index === index;
        const title = descriptors[route.key].options.title ?? route.name;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            accessibilityLabel={title}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={[styles.tab, inClockStrip && styles.stripTab, selected && styles.selected]}>
            <AppText
              variant="control"
              tone={selected ? 'onSelected' : inClockStrip ? 'onBackground' : 'onTabBar'}
              maxFontSizeMultiplier={inClockStrip ? 1 : 1.4}
              numberOfLines={1}
              style={inClockStrip && styles.stripText}>
              {title}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = ({ colors, bevel }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: colors.tabBar, borderColor: bevel?.light ?? colors.line },
    bottom: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingTop: space.sm,
      paddingHorizontal: space.md,
      borderTopWidth: borderWidth,
    },
    side: { position: 'absolute', top: 0, bottom: 0 },
    rail: { gap: space.sm, paddingRight: space.sm },
    // Sits low, because the clock and battery take the top of this strip. It keeps
    // the background color, which is the one they are readable on.
    strip: { backgroundColor: colors.background, gap: space.sm, justifyContent: 'flex-end' },
    stripText: { fontSize: 14 },
    stripTab: { alignItems: 'center', paddingHorizontal: 0 },
    tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
    selected: { backgroundColor: colors.selected },
  });
