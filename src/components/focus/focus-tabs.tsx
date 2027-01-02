/** The tabs of Focus Mode, and the list that says which of them a game has there. */

import { Fragment, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { focusTabs, isFocusTab, setFocusTab, toFocusTabs, type FocusTabId } from '@/domain/games/focus';
import type { Game } from '@/domain/games/game';
import { longestTabName } from '@/domain/games/own-tab';
import type { TabId } from '@/domain/games/tabs';
import { useJournal } from '@/state/journal-context';
import { space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Menu } from '@/components/ui/menu';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { Problem, useSave } from '@/components/page/form-screen';
import { MinimizeButton } from '@/components/page/window-buttons';
import { ActionBox, TabBox, tabGap, useTabLine } from '@/components/tabs/tab-box';
import type { TabIcon } from '@/components/tabs/tab-icons';
import { Field } from '@/components/writing/field';
import { useGameTabs } from '@/components/game/game-tabs';

export type FocusTab = { id: string; label: string; emoji?: string };

const icons: Record<FocusTabId, TabIcon> = {
  goals: 'done',
  map: 'place',
  guide: 'guide',
  pinned: 'pin',
  controls: 'controls',
};

/** Map shows what Maps does, the whole journal is too much to read beside a TV, and a script isn't about playing. */
const leftOut: readonly string[] = ['journal', 'place', 'script'];

/** Every tab this game can have in Focus Mode, and the ones it has. Null until it has loaded. */
export function useFocusTabs(game: Game | null | undefined): { all: FocusTab[]; shown: FocusTab[] } | null {
  const tabs = useGameTabs(game);
  if (!game || !tabs) return null;
  const all: FocusTab[] = [
    ...Object.entries(focusTabs).map(([id, label]) => ({ id, label })),
    ...tabs.all.filter(({ id }) => !leftOut.includes(id)),
  ];
  const ids = toFocusTabs(
    game.focusTabs,
    all.map(({ id }) => id),
  );
  return { all, shown: all.filter(({ id }) => ids.includes(id)) };
}

type RowProps = {
  tabs: FocusTab[];
  open: string;
  onOpen: (id: string) => void;
  onManage: () => void;
  /** Gives the pane the whole page, or half of it again. Left out where there is only one. */
  fill?: { isFull: boolean; onPress: () => void };
};

/** The tabs of one pane. The row slides sideways when they don't fit. */
export function FocusTabRow({ tabs, open, onOpen, onManage, fill }: RowProps) {
  const line = useTabLine('bottom');
  const { colors } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const name = tabs.find(({ id }) => id === open)?.label ?? '';
  return (
    <View style={styles.row}>
      <ScrollView
        ref={scroller}
        horizontal
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        style={styles.fill}
        contentContainerStyle={styles.grow}>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {tabs.map(({ id, label, emoji }) => (
            <Fragment key={id}>
              <View
                style={[styles.tab, id !== open && line]}
                onLayout={({ nativeEvent }) => {
                  // The open one stays in view, with a bit of the one before it.
                  if (id !== open) return;
                  scroller.current?.scrollTo({ x: Math.max(0, nativeEvent.layout.x - 40), animated: false });
                }}>
                <TabBox
                  edge="bottom"
                  label={label}
                  accessibilityLabel={label}
                  selected={id === open}
                  onPress={() => onOpen(id)}
                  icon={
                    emoji
                      ? (color) => <PixelEmoji emoji={emoji} color={color} />
                      : isFocusTab(id)
                        ? icons[id]
                        : (id as TabId)
                  }
                />
              </View>
              <View style={[line, { width: tabGap }]} />
            </Fragment>
          ))}
        </View>
        <View style={line}>
          <ActionBox
            icon="manage"
            label="Tabs"
            dashed
            accessibilityLabel="Add or remove tabs"
            onPress={onManage}
          />
        </View>
      </ScrollView>
      {fill && (
        <View style={[line, styles.window]}>
          <MinimizeButton
            ink={colors.onBackground}
            fill={colors.background}
            glyph={fill.isFull ? 'restore' : 'maximize'}
            label={fill.isFull ? 'Show two again' : `Fill the screen with ${name}`}
            onPress={fill.onPress}
          />
        </View>
      )}
    </View>
  );
}

/** A new tab made here starts with this, and its own form can change it. */
const newEmoji = '⭐';

/** Which tabs show, and a box to make another. A new one is the game's own tab too. */
export function FocusTabsMenu({
  gameId,
  all,
  shown,
  onMade,
  onClose,
}: {
  gameId: string;
  all: FocusTab[];
  shown: FocusTab[];
  /** With the id of a new one. */
  onMade: (id: string) => void;
  onClose: () => void;
}) {
  const { games, ownTabs } = useJournal();
  const { saving, problem, run, clearProblem } = useSave();
  const [name, setName] = useState('');
  const [isLast, setIsLast] = useState(false);
  const ids = shown.map(({ id }) => id);
  const turn = (id: string) => {
    const next = setFocusTab(ids, id, !ids.includes(id));
    setIsLast(next === null);
    if (next !== null) void run(() => games.setFocusTabs(gameId, next));
  };
  const add = () =>
    run(async () => {
      const id = await ownTabs.save(gameId, null, { name: name.trim(), emoji: newEmoji });
      await games.setFocusTabs(gameId, [...ids, id].join(','));
      onMade(id);
      onClose();
    });
  return (
    <Menu title="Tabs" closeLabel="Done" finds onClose={onClose}>
      <View style={styles.choices}>
        {all.map(({ id, label }) => (
          <View key={id} style={styles.choice}>
            <CheckRow label={label} checked={ids.includes(id)} onPress={() => turn(id)} />
          </View>
        ))}
      </View>
      {isLast && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          At least two stay.
        </AppText>
      )}
      <Field
        label="Name of a new tab"
        autoCapitalize="sentences"
        placeholder="Recipes, Theories, Builds"
        mic={false}
        maxLength={longestTabName}
        value={name}
        onChangeText={(text) => {
          setName(text);
          clearProblem();
        }}
      />
      <Button label="+ Tab" small disabled={saving || !name.trim()} onPress={() => void add()} />
      <AppText variant="small">It shows on the game&apos;s page too.</AppText>
      <Problem text={problem} />
    </Menu>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  tabs: { flexDirection: 'row', flexGrow: 1 },
  tab: { flexGrow: 1 },
  // Two beside each other, so making a new one below them stays in sight.
  choices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  choice: { flexGrow: 1, flexBasis: '40%' },
  window: { justifyContent: 'center', paddingHorizontal: space.xs },
});
