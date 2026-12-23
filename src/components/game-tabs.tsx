import { router } from 'expo-router';
import { Fragment, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Game } from '@/domain/game';
import { countTabs, isTabOn, tabIds, tabs, toTabChoices, type TabCounts, type TabId } from '@/domain/tabs';
import { useEntries, usePeople, usePlaces } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { clockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { AppText } from './app-text';
import { tabIcons } from './tab-icons';

/** The tabs a game shows and how much is in each. Null until it has loaded. */
export function useGameTabs(game: Game | null | undefined): { ids: TabId[]; counts: TabCounts } | null {
  const id = game?.id ?? '';
  const entries = useEntries(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  if (!game || !entries || !places || !people) return null;
  const counts = countTabs(entries, places.length, people.length);
  const choices = toTabChoices(game.tabs);
  return { ids: tabIds.filter((tab) => isTabOn(tab, game.genre, choices, counts)), counts };
}

type Props = {
  gameId: string;
  ids: TabId[];
  counts: TabCounts;
  open: TabId;
  onOpen: (tab: TabId) => void;
};

const gap = 4;

/** Down the strip that holds the clock on iPhone Duo, below it. */
export function TabColumn({ gameId, ids, counts, open, onOpen }: Props) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const { rail } = useLayout();
  const side = rail ?? 'right';
  const line = side === 'right' ? styles.lineLeft : styles.lineRight;
  return (
    <View style={[styles.column, { [side]: 0, width: insets[side] }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grow}>
        <View accessibilityRole="tablist">
          {ids.map((id) => (
            <Fragment key={id}>
              <View style={id === open ? undefined : line}>
                <Tab id={id} count={counts[id]} selected={id === open} onPress={() => onOpen(id)} fixed />
              </View>
              <View style={[line, { height: gap }]} />
            </Fragment>
          ))}
        </View>
        <View style={line}>
          <ManageTab gameId={gameId} fixed />
        </View>
        <View style={[line, styles.rest]} />
      </ScrollView>
    </View>
  );
}

/** One row that scrolls sideways, everywhere else. */
export function TabRow({ gameId, ids, counts, open, onOpen }: Props) {
  const styles = useStyles(makeStyles);
  const scroller = useRef<ScrollViewInstance>(null);
  const line = styles.lineBottom;
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.grow}>
      <View accessibilityRole="tablist" style={styles.row}>
        {ids.map((id) => (
          <Fragment key={id}>
            <View
              style={[styles.stretch, id !== open && line]}
              onLayout={({ nativeEvent }) => {
                // The open tab stays in view, with a bit of the one before it.
                if (id === open) {
                  scroller.current?.scrollTo({ x: Math.max(0, nativeEvent.layout.x - 60), animated: false });
                }
              }}>
              <Tab id={id} count={counts[id]} selected={id === open} onPress={() => onOpen(id)} />
            </View>
            <View style={[line, { width: gap }]} />
          </Fragment>
        ))}
      </View>
      <View style={line}>
        <ManageTab gameId={gameId} />
      </View>
    </ScrollView>
  );
}

function Tab({
  id,
  count,
  selected,
  onPress,
  fixed,
}: {
  id: TabId;
  count: number;
  selected: boolean;
  onPress: () => void;
  fixed?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const { colors, dark, bevel } = useTheme();
  const onLeft = useLayout().rail === 'left';
  const closed = bevel ? 'onSurfaceRaised' : 'onBackgroundMuted';
  const tone = selected ? (dark ? 'mainTitle' : 'onAccent') : closed;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      aria-selected={selected}
      accessibilityLabel={count > 0 ? `${tabs[id]}, ${count}` : tabs[id]}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={tabs[id]}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tab,
        fixed && styles.fixed,
        selected && [
          styles.open,
          !dark && styles.openInLight,
          fixed ? styles.openInColumn : styles.openInRow,
        ],
        pressed && styles.pressed,
      ]}>
      {selected && (
        // A bar and a pointer, so that color isn't the only sign.
        <View
          style={[styles.bar, fixed ? [styles.barInColumn, onLeft && styles.barOnRight] : styles.barInRow]}
        />
      )}
      <View>
        {selected && (
          <Svg width={8} height={14} viewBox="0 0 4 7" style={styles.pointer}>
            <Path fill={dark ? colors.accent : colors.onAccent} d="M0 0h1v1h1v1h1v1h1v1H3v1H2v1H1v1H0z" />
          </Svg>
        )}
        <Icon name={id} color={colors[tone]} />
      </View>
      <Label text={tabs[id]} tone={tone} fixed={fixed} />
    </Pressable>
  );
}

function ManageTab({ gameId, fixed }: { gameId: string; fixed?: boolean }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Choose tabs"
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle="Tabs"
      onPress={() => router.push({ pathname: '/game/[id]/tabs', params: { id: gameId } })}
      style={({ pressed }) => [styles.tab, fixed && styles.fixed, styles.manage, pressed && styles.pressed]}>
      <Icon name="manage" color={colors.onBackground} />
      <Label text="Tabs" tone="onBackground" fixed={fixed} />
    </Pressable>
  );
}

const Icon = ({ name, color }: { name: keyof typeof tabIcons; color: string }) => (
  <Svg width={22} height={20} viewBox="0 0 11 10">
    <Path fill={color} d={tabIcons[name]} />
  </Svg>
);

function Label({ text, tone, fixed }: { text: string; tone: keyof Theme['colors']; fixed?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <AppText
      variant="control"
      tone={tone}
      numberOfLines={1}
      // The strip has no room to grow. Holding a tab there shows its name large.
      maxFontSizeMultiplier={fixed ? 1 : 1.4}
      style={styles.label}>
      {text}
    </AppText>
  );
}

const makeStyles = ({ colors, bevel }: Theme) =>
  StyleSheet.create({
    column: { position: 'absolute', top: clockHeight, bottom: 0 },
    grow: { flexGrow: 1 },
    rest: { flexGrow: 1 },
    row: { flexDirection: 'row', flexGrow: 1 },
    stretch: { flexGrow: 1 },
    lineLeft: { borderLeftWidth: borderWidth, borderColor: colors.accent },
    lineRight: { borderRightWidth: borderWidth, borderColor: colors.accent },
    lineBottom: { borderBottomWidth: borderWidth, borderColor: colors.accent },
    tab: {
      minHeight: 48,
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: bevel ? colors.surfaceRaised : colors.background,
    },
    fixed: { height: 44, minHeight: 44, paddingHorizontal: 0, paddingVertical: 0 },
    open: { borderColor: colors.accent },
    bar: { position: 'absolute', backgroundColor: colors.accent },
    barInRow: { top: 0, left: 0, right: 0, height: 3 },
    barInColumn: { top: 0, bottom: 0, left: 0, width: 4 },
    barOnRight: { left: undefined, right: 0 },
    pointer: { position: 'absolute', left: -14, top: 3 },
    // The page's own color is too close to the other tabs in light themes.
    openInLight: { backgroundColor: colors.accent },
    openInColumn: { borderLeftWidth: 0, borderRightWidth: 0 },
    openInRow: { borderBottomWidth: 0 },
    manage: { backgroundColor: 'transparent', borderStyle: 'dashed' },
    pressed: { opacity: 0.6 },
    label: { fontSize: 11, lineHeight: 13 },
  });
