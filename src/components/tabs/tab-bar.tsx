/** The four main tabs. */

import { router } from 'expo-router';
import { TopTabs } from 'expo-router/js-top-tabs';
import { Fragment, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { usePlayerOn } from '@/state/preferences';
import { buzz } from '@/state/haptics';
import { useGameOnStand, useLastGame } from '@/state/records';
import { lastTab } from '@/state/last-tab';
import { space, useStyles, type Theme } from '@/theme';
import { useClockHeight, useLayout, useRailWidth, useScreenInsets } from '@/theme/layout';

import { TabsSessionBar } from '@/components/session/session-bar';
import { StripBack, useTabBack } from './strip-back';
import { ActionBox, TabBox, tabGap, useTabLine } from './tab-box';
import type { TabIcon } from './tab-icons';

type Props = Parameters<NonNullable<ComponentProps<typeof TopTabs>['tabBar']>>[0];

const icons: Record<string, TabIcon> = {
  index: 'home',
  inbox: 'manage',
  player: 'player',
  more: 'options',
};

/** Home, held this long, opens the game that is being played. */
const openMs = 540;

/** Drawn like the tabs of a game. Along the bottom, or down the side on wide screens. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: Props) {
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const { rail, inClockStrip } = useLayout();
  const width = useRailWidth();
  const clockHeight = useClockHeight();
  const lastGame = useLastGame();
  const onStand = useGameOnStand();
  const openStand = () =>
    onStand && router.push({ pathname: '/game/[id]', params: { id: onStand.id, tab: lastTab(onStand.id) } });
  const hasPlayer = usePlayerOn();
  const closeOpen = useTabBack(state.routes[state.index].name);
  const edge = rail === 'left' ? 'right' : rail === 'right' ? 'left' : 'top';
  const line = useTabLine(edge);
  const between = [line, rail ? { height: tabGap } : { width: tabGap }];
  // Turning the player off takes their tab away too.
  const routes = state.routes.filter(({ name }) => name !== 'player' || hasPlayer);
  const tabs = routes.map((route, index) => {
    const selected = state.routes[state.index].key === route.key;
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
            {...(route.name === 'index' &&
              onStand && {
                holdMs: openMs,
                onLongPress: () => {
                  buzz('hold');
                  openStand();
                },
                accessibilityActions: [{ name: 'current', label: `Open ${onStand.title}` }],
                onAccessibilityAction: openStand,
              })}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
          />
        </View>
      </Fragment>
    );
  });
  if (!rail) {
    return (
      <>
        <TabsSessionBar />
        <View
          accessibilityRole="tablist"
          style={[styles.bar, styles.row, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
          <View style={between} />
          {tabs}
          <View style={between} />
        </View>
      </>
    );
  }
  const side = [styles.bar, styles.side, { width, [rail]: -width }];
  if (inClockStrip) {
    const [home] = state.routes;
    return (
      <>
        <TabsSessionBar />
        {/* The clock and battery are over the top of this strip. */}
        <View style={[side, { paddingTop: clockHeight }]}>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.grow}
            alwaysBounceVertical={false}
            showsVerticalScrollIndicator={false}>
            <View accessibilityRole="tablist">{tabs}</View>
            {lastGame && (
              // Apart from the tabs, because it opens a page instead of being one.
              <View style={[line, styles.apart]}>
                <ActionBox
                  icon="forward"
                  label="Last game"
                  accessibilityLabel={`Last game, ${lastGame.title}`}
                  onPress={() =>
                    router.push({
                      pathname: '/game/[id]',
                      params: { id: lastGame.id, tab: lastTab(lastGame.id) },
                    })
                  }
                  fixed
                />
              </View>
            )}
            <View style={[line, styles.fill]} />
          </ScrollView>
          {/* The end of the strip is only ever for Back. It closes what is open first, and Home itself has none. */}
          {(closeOpen || state.index > 0) && (
            <StripBack
              onPress={closeOpen?.press ?? (() => navigateToTab(home.key))}
              label={closeOpen?.label}
            />
          )}
        </View>
      </>
    );
  }
  return (
    <>
      <TabsSessionBar />
      <View accessibilityRole="tablist" style={[side, rail === 'left' && { paddingLeft: insets.left }]}>
        <View style={[line, { height: insets.top + space.md }]} />
        {tabs}
        <View style={[line, styles.fill]} />
      </View>
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: colors.background },
    row: { flexDirection: 'row' },
    share: { flex: 1 },
    side: { position: 'absolute', top: 0, bottom: 0 },
    fill: { flex: 1 },
    grow: { flexGrow: 1 },
    // The room of a tab and a bit, so it stands on its own.
    apart: { paddingTop: 44 + space.lg },
  });
