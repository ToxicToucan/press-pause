import { TopTabs } from 'expo-router/js-top-tabs';
import { Fragment, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { space, useStyles, type Theme } from '@/theme';
import { useClockHeight, useLayout, useRailWidth, useScreenInsets } from '@/theme/layout';

import { TabBox, tabGap, useTabLine } from './tab-box';
import type { TabIcon } from './tab-icons';

type Props = Parameters<NonNullable<ComponentProps<typeof TopTabs>['tabBar']>>[0];

const icons: Record<string, TabIcon> = { index: 'home', library: 'library', more: 'more' };

/** Drawn like the tabs of a game. Along the bottom, or down the side on wide screens. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: Props) {
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const { rail, inClockStrip } = useLayout();
  const width = useRailWidth();
  const clockHeight = useClockHeight();
  const edge = rail === 'left' ? 'right' : rail === 'right' ? 'left' : 'top';
  const line = useTabLine(edge);
  const between = [line, rail ? { height: tabGap } : { width: tabGap }];
  const tabs = state.routes.map((route, index) => {
    const selected = state.index === index;
    const title = descriptors[route.key].options.title ?? route.name;
    return (
      <Fragment key={route.key}>
        {index > 0 && <View style={between} />}
        <View style={[!rail && styles.share, !selected && line]}>
          <TabBox
            icon={icons[route.name]}
            label={title}
            accessibilityLabel={title}
            selected={selected}
            edge={edge}
            fixed={inClockStrip}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
          />
        </View>
      </Fragment>
    );
  });
  if (!rail) {
    return (
      <View
        accessibilityRole="tablist"
        style={[styles.bar, styles.row, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
        <View style={between} />
        {tabs}
        <View style={between} />
      </View>
    );
  }
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        styles.side,
        { width, [rail]: -width },
        rail === 'left' && { paddingLeft: insets.left },
        // The clock and battery are over the top of this strip.
        inClockStrip && { paddingTop: clockHeight },
      ]}>
      {/* Low in the strip, where Back is on the other pages. On top in a rail. */}
      <View style={[line, inClockStrip ? styles.fill : { height: insets.top + space.md }]} />
      {tabs}
      <View style={[line, inClockStrip ? { height: insets.bottom + space.sm } : styles.fill]} />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: colors.background },
    row: { flexDirection: 'row' },
    share: { flex: 1 },
    side: { position: 'absolute', top: 0, bottom: 0 },
    fill: { flex: 1 },
  });
