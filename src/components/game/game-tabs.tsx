/** The tabs on a game's page, and moving them. */

import { router } from 'expo-router';
import { Fragment, useEffect, useRef, type ComponentProps, type RefObject } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { moveBox, movesFor, placeBox, type Part } from '@/domain/basics/boxes';
import type { Game } from '@/domain/games/game';
import type { OwnTab } from '@/domain/games/own-tab';
import {
  countTabs,
  fromTabChoices,
  isTab,
  isTabOn,
  tabIds,
  tabs,
  toTabChoices,
  setTabOn,
  toTabOrder,
  type TabCounts,
  type TabId,
} from '@/domain/games/tabs';
import type { TourStep } from '@/domain/app/tour';
import { useJournal } from '@/state/journal-context';
import { useScripts } from '@/state/preferences';
import {
  useAchievements,
  useEntries,
  useOwnTabs,
  usePeople,
  useMaps,
  usePlaces,
  useScript,
} from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useClockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import { ArrangeSlot, useArranging, type TapAway } from '@/components/touch/arrange';
import { useShakeThenHold } from '@/components/touch/motion';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { StripBack, StripEnd } from '@/components/tabs/strip-back';
import { ActionBox, TabBox, tabGap, useTabLine } from '@/components/tabs/tab-box';
import { TourSpot } from '@/components/tour/tour-spot';
import type { Bin } from '@/components/touch/trash-bin';
import { useUndo } from '@/components/ui/undo';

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
  /** Everything to show, in the player's order. */
  all: ShownTab[];
  /** The same with the ones that are off. */
  order: Part[];
};

/** The tabs a game shows and how much is in each. Null until it has loaded. */
export function useGameTabs(game: Game | null | undefined): GameTabs | null {
  const id = game?.id ?? '';
  const entries = useEntries(id);
  const places = usePlaces(id);
  const maps = useMaps(id);
  const people = usePeople(id);
  const own = useOwnTabs(id);
  const achievements = useAchievements(id);
  const writesScripts = useScripts();
  const page = useScript(writesScripts ? id : '');
  if (!game || !entries || !places || !maps || !people || !own || !achievements) return null;
  if (writesScripts === undefined || (writesScripts && !page)) return null;
  const counts = countTabs(
    entries,
    places.length + maps.length,
    people.length,
    achievements.length,
    page?.script?.parts.length,
  );
  const choices = toTabChoices(game.tabs);
  const ids = tabIds.filter((tab) =>
    isTabOn(tab, game.genre, choices, counts, writesScripts, game.startingTabs),
  );
  const mine = own.map(({ id: tab, name, emoji }) => ({
    id: tab,
    label: name,
    emoji,
    count: entries.filter(({ tabId, parentId }) => tabId === tab && !parentId).length,
  }));
  const order = toTabOrder(
    game.tabOrder,
    own.map((tab) => tab.id),
  ).filter((part) => part.id !== 'script' || writesScripts);
  const shown = [...ids.map((tab) => describeTab(tab, counts)), ...mine];
  const all = order.flatMap((part) => shown.find((tab) => tab.id === part.id) ?? []);
  return { ids, counts, own, all, order };
}

type Props = {
  game: Game;
  shown: ShownTab[];
  /** Every tab, also the ones that are off. */
  order: Part[];
  open: string;
  onOpen: (tab: string) => void;
  /** Set while the tabs can be moved, when the page under them has to keep still. */
  onArranging: (away: TapAway | null) => void;
  /** The trash bin of the page. */
  bin: Bin;
};

/** Moving tabs by dragging, and taking one away. Every step can be undone. */
function useTabMoves(
  { game, shown, order, open, onOpen, onArranging, bin }: Props,
  scroll: { scroller: RefObject<ScrollViewInstance | null>; areaRef: RefObject<ViewInstance | null> },
  across: boolean,
) {
  const { games, ownTabs } = useJournal();
  const offer = useUndo();
  const scrolled = useRef(0);
  const { id: gameId } = game;
  const visible = shown.map((tab) => tab.id);
  // Every change of the tabs goes the same way: do it, then offer undo, or another try.
  const attempt = (save: () => Promise<unknown>, done: string, undo: () => Promise<unknown>) => {
    save().then(
      () => offer(done, undo),
      () => offer("That didn't save", save, 'Try again'),
    );
  };
  const nameOf = (id: string) => shown.find((tab) => tab.id === id)?.label ?? '';
  const reorder = (id: string, next: Part[]) => {
    if (next === order) return false;
    const saved = next.map((part) => part.id).join();
    attempt(
      () => games.setTabOrder(gameId, saved),
      `Moved ${nameOf(id)}`,
      () => games.setTabOrder(gameId, game.tabOrder),
    );
    return true;
  };
  // Holding a tab makes them wobble, as the apps on a Home Screen do. The dragging itself is shared with
  // the boxes of a page.
  const arranger = useArranging({
    ...scroll,
    place: () => scrolled.current,
    across,
    what: 'tabs',
    order: visible.join(),
    onDrop: (id, spot) => reorder(id, placeBox(order, id, spot)),
    bin,
    toBin: (id) => {
      const tab = shown.find((one) => one.id === id);
      if (!tab || id === 'journal') return null;
      return { label: isTab(id) ? 'Turn off' : 'Delete', onDrop: () => takeAway(tab) };
    },
  });
  const { away } = arranger;
  useEffect(() => {
    if (!away) return;
    onArranging(away);
    return () => onArranging(null);
  }, [away, onArranging]);

  /** Deletes one of the player's own, and only turns off a built-in one. Nothing in it is lost. */
  const takeAway = ({ id, label }: ShownTab) => {
    if (id === open) onOpen('journal');
    if (!isTab(id)) {
      attempt(
        () => ownTabs.remove(id),
        `Deleted the ${label} tab. What was in it stays in Journal`,
        () => ownTabs.restore(id),
      );
      return;
    }
    attempt(
      () => games.setTabs(gameId, fromTabChoices(setTabOn(toTabChoices(game.tabs), id, false))),
      `${label} is off. What was in it is kept`,
      () => games.setTabs(gameId, game.tabs),
    );
  };
  // On a wide screen the tabs are under each other, so the words have to fit.
  const words = across ? { up: 'Move left', down: 'Move right' } : { up: 'Move up', down: 'Move down' };
  return {
    arranger,
    onScroll: (offset: number) => {
      scrolled.current = offset;
    },
    /** Everything that a hold gives, for VoiceOver. */
    actionsFor: (tab: ShownTab) => [
      ...movesFor(tab.id, visible).flatMap(({ to }) =>
        to === 'top'
          ? []
          : [{ label: words[to], onPress: () => reorder(tab.id, moveBox(order, tab.id, to, visible)) }],
      ),
      ...(tab.id === 'journal' ? [] : [{ label: takeAwayWords(tab), onPress: () => takeAway(tab) }]),
    ],
    takeAway,
  };
}

const takeAwayWords = ({ id, label }: ShownTab) =>
  isTab(id) ? `Turn off ${label}` : `Delete the ${label} tab`;

/** Down the strip that holds the clock on iPhone Duo, below it. */
export function TabColumn({ onBack, ...props }: Props & { onBack: () => void }) {
  const { game, shown, open, onOpen } = props;
  const insets = useScreenInsets();
  const { rail } = useLayout();
  const top = useClockHeight();
  const side = rail ?? 'right';
  const edge = side === 'right' ? 'left' : 'right';
  const line = useTabLine(edge);
  const scroller = useRef<ScrollViewInstance>(null);
  const area = useRef<ViewInstance>(null);
  const height = useRef(0);
  const moves = useTabMoves(props, { scroller, areaRef: area }, false);
  const { arranger } = moves;
  return (
    <View ref={area} style={[styles.column, { top, [side]: 0, width: insets[side] }]}>
      <ScrollView
        ref={scroller}
        style={styles.fill}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!arranger.isLocked}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => moves.onScroll(nativeEvent.contentOffset.y)}
        onLayout={({ nativeEvent }) => {
          height.current = nativeEvent.layout.height;
        }}
        contentContainerStyle={styles.grow}>
        <View accessibilityRole="tablist">
          {shown.map((tab) => (
            <Fragment key={tab.id}>
              <View
                style={[tab.id !== open && line, arranger.heldId === tab.id && styles.above]}
                onLayout={({ nativeEvent: { layout } }) => {
                  // The page can open on a tab that is further down than fits.
                  const end = layout.y + layout.height + tabGap;
                  if (tab.id === open && height.current > 0 && end > height.current) {
                    scroller.current?.scrollTo({ y: end - height.current, animated: false });
                  }
                }}>
                <Tab
                  tab={tab}
                  gameId={game.id}
                  moves={moves}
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
        {!arranger.isOn && (
          <View style={line}>
            <ManageTab gameId={game.id} fixed />
          </View>
        )}
        <View style={[line, styles.rest]} />
      </ScrollView>
      {arranger.isOn ? (
        // Where Back is, so it never scrolls out of sight.
        <StripEnd {...done} onPress={arranger.stop} />
      ) : (
        <StripBack onPress={onBack} />
      )}
    </View>
  );
}

/** One row that scrolls sideways, everywhere else. `onBack` puts Back before it, once the banner's own is gone. */
export function TabRow({ onBack, ...props }: Props & { onBack?: () => void }) {
  const { game, shown, open, onOpen } = props;
  const scroller = useRef<ScrollViewInstance>(null);
  const area = useRef<ViewInstance>(null);
  const moves = useTabMoves(props, { scroller, areaRef: area }, true);
  const { arranger } = moves;
  const line = useTabLine('bottom');
  const { isOn } = arranger;
  return (
    <View ref={area} style={styles.beside}>
      {onBack && (
        <>
          <View style={line}>
            <ActionBox icon="back" label="Back" accessibilityLabel="Back" onPress={onBack} />
          </View>
          <View style={[line, { width: tabGap }]} />
        </>
      )}
      <ScrollView
        ref={scroller}
        horizontal
        // Tapping the clock scrolls the page, not this.
        scrollsToTop={false}
        scrollEnabled={!arranger.isLocked}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => moves.onScroll(nativeEvent.contentOffset.x)}
        // Out to the edge of the screen, so a tab that is cut off shows there are more.
        style={[styles.fill, !isOn && styles.bleed]}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.grow, !isOn && styles.bled]}>
        <View accessibilityRole="tablist" style={styles.row}>
          {shown.map((tab) => (
            <Fragment key={tab.id}>
              <View
                style={[styles.stretch, tab.id !== open && line, arranger.heldId === tab.id && styles.above]}
                onLayout={({ nativeEvent }) => {
                  // The open tab stays in view, with a bit of the one before it.
                  if (tab.id === open) {
                    scroller.current?.scrollTo({
                      x: Math.max(0, nativeEvent.layout.x - 60),
                      animated: false,
                    });
                  }
                }}>
                <Tab
                  tab={tab}
                  gameId={game.id}
                  moves={moves}
                  selected={tab.id === open}
                  onPress={() => onOpen(tab.id)}
                  edge="bottom"
                />
              </View>
              <View style={[line, { width: tabGap }]} />
            </Fragment>
          ))}
        </View>
        {!isOn && (
          <View style={line}>
            <ManageTab gameId={game.id} />
          </View>
        )}
      </ScrollView>
      {isOn && (
        // Beside the tabs, so it never scrolls out of sight.
        <View style={line}>
          <ActionBox {...done} onPress={arranger.stop} />
        </View>
      )}
    </View>
  );
}

const tabSteps: Record<string, TourStep> = { notes: 'write', person: 'people', place: 'places' };

/** One tab, which can be held and dragged. */
function Tab({
  tab,
  gameId,
  moves: { arranger, actionsFor, takeAway },
  onPress,
  ...props
}: Pick<ComponentProps<typeof TabBox>, 'selected' | 'onPress' | 'edge' | 'fixed'> & {
  tab: ShownTab;
  gameId: string;
  moves: ReturnType<typeof useTabMoves>;
}) {
  const own = useStyles(makeStyles);
  const { id, label, count, emoji } = tab;
  const { isOn } = arranger;
  const held = useShakeThenHold(() => arranger.start(id, true));
  const actions = actionsFor(tab);
  // Everything a hold can do is also an action here, for someone who can't see the tabs move.
  const box = (
    <TabBox
      {...props}
      // Once they wobble a tap must not open one, or a slip of the finger would.
      onPress={(event) => {
        if (!isOn) onPress?.(event);
      }}
      onLongPress={held.hold}
      isLifted={arranger.heldId === id}
      delayLongPress={isOn ? 120 : 500}
      accessibilityHint="Hold to move the tabs"
      accessibilityActions={actions.map((action) => ({ name: action.label, label: action.label }))}
      onAccessibilityAction={({ nativeEvent }: AccessibilityActionEvent) =>
        actions.find((action) => action.label === nativeEvent.actionName)?.onPress()
      }
      icon={emoji ? (color) => <PixelEmoji emoji={emoji} color={color} /> : (id as TabId)}
      label={label}
      accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
    />
  );
  const step = tabSteps[id];
  return (
    <ArrangeSlot id={id} arranger={arranger} tab>
      <Animated.View style={[styles.stretch, held.style]}>
        {step ? (
          <TourSpot step={step} gameId={gameId} inside>
            {box}
          </TourSpot>
        ) : (
          box
        )}
      </Animated.View>
      {isOn && id !== 'journal' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={takeAwayWords(tab)}
          hitSlop={{ left: 10, bottom: 10 }}
          onPress={() => takeAway(tab)}
          style={own.remove}>
          <AppText variant="control" tone="onSurfaceRaised" maxFontSizeMultiplier={1} style={own.cross}>
            ×
          </AppText>
        </Pressable>
      )}
    </ArrangeSlot>
  );
}

/** The way out while the tabs can be moved. */
const done = { icon: 'done', label: 'Done', accessibilityLabel: 'Done moving tabs' } as const;

/** The last tab, which opens the page to choose tabs. */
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
  above: { zIndex: 1 },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    remove: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surfaceRaised,
    },
    cross: { fontSize: 16, lineHeight: 16 },
  });
