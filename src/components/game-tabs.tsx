import { router } from 'expo-router';
import { Fragment, useRef, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import type { Game } from '@/domain/game';
import type { OwnTab } from '@/domain/own-tab';
import { countTabs, isTabOn, tabIds, tabs, toTabChoices, type TabCounts, type TabId } from '@/domain/tabs';
import type { TourStep } from '@/domain/tour';
import { useAchievements, useEntries, useOwnTabs, usePeople, usePlaces } from '@/state/journal-provider';
import { space } from '@/theme';
import { useClockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { PixelEmoji } from './pixel-emoji';
import { StripBack } from './strip-back';
import { ActionBox, TabBox, tabGap, useTabLine } from './tab-box';
import { TourSpot } from './tour-spot';

/** One tab as it is drawn. `emoji` is set on the player's own. */
export type ShownTab = { id: string; label: string; count: number; emoji?: string };

export const describeTab = (id: TabId, counts: TabCounts): ShownTab => ({
  id,
  label: tabs[id],
  count: counts[id],
});

export type GameTabs = {
  /** The built-in ones that are on, and how much is in all of them. */
  ids: TabId[];
  counts: TabCounts;
  own: OwnTab[];
  /** Everything to show, in order. The player's own come last. */
  all: ShownTab[];
};

/** The tabs a game shows and how much is in each. Null until it has loaded. */
export function useGameTabs(game: Game | null | undefined): GameTabs | null {
  const id = game?.id ?? '';
  const entries = useEntries(id);
  const places = usePlaces(id);
  const people = usePeople(id);
  const own = useOwnTabs(id);
  const achievements = useAchievements(id);
  if (!game || !entries || !places || !people || !own || !achievements) return null;
  const counts = countTabs(entries, places.length, people.length, achievements.length);
  const choices = toTabChoices(game.tabs);
  const ids = tabIds.filter((tab) => isTabOn(tab, game.genre, choices, counts));
  const mine = own.map(({ id: tab, name, emoji }) => ({
    id: tab,
    label: name,
    emoji,
    count: entries.filter(({ tabId, parentId }) => tabId === tab && !parentId).length,
  }));
  return { ids, counts, own, all: [...ids.map((tab) => describeTab(tab, counts)), ...mine] };
}

type Props = {
  gameId: string;
  shown: ShownTab[];
  open: string;
  onOpen: (tab: string) => void;
};

/** Down the strip that holds the clock on iPhone Duo, below it. */
export function TabColumn({ gameId, shown, open, onOpen, onBack }: Props & { onBack: () => void }) {
  const insets = useScreenInsets();
  const { rail } = useLayout();
  const top = useClockHeight();
  const side = rail ?? 'right';
  const edge = side === 'right' ? 'left' : 'right';
  const line = useTabLine(edge);
  const scroller = useRef<ScrollViewInstance>(null);
  const height = useRef(0);
  return (
    <View style={[styles.column, { top, [side]: 0, width: insets[side] }]}>
      <ScrollView
        ref={scroller}
        style={styles.fill}
        showsVerticalScrollIndicator={false}
        onLayout={({ nativeEvent }) => {
          height.current = nativeEvent.layout.height;
        }}
        contentContainerStyle={styles.grow}>
        <View accessibilityRole="tablist">
          {shown.map((tab) => (
            <Fragment key={tab.id}>
              <View
                style={tab.id === open ? undefined : line}
                onLayout={({ nativeEvent: { layout } }) => {
                  // The page can open on a tab that is further down than fits.
                  const end = layout.y + layout.height + tabGap;
                  if (tab.id === open && height.current > 0 && end > height.current) {
                    scroller.current?.scrollTo({ y: end - height.current, animated: false });
                  }
                }}>
                <Tab
                  tab={tab}
                  gameId={gameId}
                  selected={tab.id === open}
                  onPress={() => onOpen(tab.id)}
                  edge={edge}
                  fixed
                />
              </View>
              <View style={[line, { height: tabGap }]} />
            </Fragment>
          ))}
        </View>
        <View style={line}>
          <ManageTab gameId={gameId} fixed />
        </View>
        <View style={[line, styles.rest]} />
      </ScrollView>
      <StripBack onPress={onBack} />
    </View>
  );
}

/** One row that scrolls sideways, everywhere else. `onBack` puts Back before it, once the banner's own is gone. */
export function TabRow({ gameId, shown, open, onOpen, onBack }: Props & { onBack?: () => void }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const line = useTabLine('bottom');
  const row = (
    <ScrollView
      ref={scroller}
      horizontal
      // Tapping the clock scrolls the page, not this.
      scrollsToTop={false}
      // Out to the edge of the screen, so a tab that is cut off shows there are more.
      style={[onBack && styles.fill, styles.bleed]}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.grow, styles.bled]}>
      <View accessibilityRole="tablist" style={styles.row}>
        {shown.map((tab) => (
          <Fragment key={tab.id}>
            <View
              style={[styles.stretch, tab.id !== open && line]}
              onLayout={({ nativeEvent }) => {
                // The open tab stays in view, with a bit of the one before it.
                if (tab.id === open) {
                  scroller.current?.scrollTo({ x: Math.max(0, nativeEvent.layout.x - 60), animated: false });
                }
              }}>
              <Tab
                tab={tab}
                gameId={gameId}
                selected={tab.id === open}
                onPress={() => onOpen(tab.id)}
                edge="bottom"
              />
            </View>
            <View style={[line, { width: tabGap }]} />
          </Fragment>
        ))}
      </View>
      <View style={line}>
        <ManageTab gameId={gameId} />
      </View>
    </ScrollView>
  );
  if (!onBack) return row;
  return (
    <View style={styles.beside}>
      <View style={line}>
        <ActionBox icon="back" label="Back" accessibilityLabel="Back" onPress={onBack} />
      </View>
      <View style={[line, { width: tabGap }]} />
      {row}
    </View>
  );
}

const tabSteps: Record<string, TourStep> = { notes: 'write', person: 'people', place: 'places' };

function Tab({
  tab: { id, label, count, emoji },
  gameId,
  ...props
}: Pick<ComponentProps<typeof TabBox>, 'selected' | 'onPress' | 'edge' | 'fixed'> & {
  tab: ShownTab;
  gameId: string;
}) {
  const box = (
    <TabBox
      {...props}
      icon={emoji ? (color) => <PixelEmoji emoji={emoji} color={color} /> : (id as TabId)}
      label={label}
      accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
    />
  );
  const step = tabSteps[id];
  if (!step) return box;
  return (
    <TourSpot step={step} gameId={gameId} inside>
      {box}
    </TourSpot>
  );
}

const ManageTab = ({ gameId, fixed }: { gameId: string; fixed?: boolean }) => (
  <ActionBox
    icon="manage"
    label="Tabs"
    accessibilityLabel="Choose tabs"
    dashed
    fixed={fixed}
    onPress={() => router.push({ pathname: '/game/[id]/tabs', params: { id: gameId } })}
  />
);

const styles = StyleSheet.create({
  column: { position: 'absolute', bottom: 0 },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  beside: { flexDirection: 'row' },
  bleed: { marginRight: -space.lg },
  bled: { paddingRight: space.lg },
  rest: { flexGrow: 1 },
  row: { flexDirection: 'row', flexGrow: 1 },
  stretch: { flexGrow: 1 },
});
