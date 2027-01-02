/**
 * Focus Mode: what is needed while playing, on a phone beside the TV. One tab at a time, or two where both
 * fit. After a while the buttons leave, so what is left can be larger. docs/code/focus.md has the rules.
 */

import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import {
  addKeys,
  columnWidth,
  FocusColumn,
  FocusFoot,
  FocusHeader,
  usePhotoMenu,
  useTimerKey,
} from '@/components/focus/focus-bars';
import { GoalLine, useFocusGoals } from '@/components/focus/focus-goals';
import { FocusPane } from '@/components/focus/focus-pane';
import { FocusTabRow, FocusTabsMenu, useFocusTabs, type FocusTab } from '@/components/focus/focus-tabs';
import { RestContext, useRest } from '@/components/focus/rest';
import { writeEntry } from '@/components/journal/entry-actions';
import { openGoals } from '@/components/session/session-button';
import { BackKey } from '@/components/tabs/strip-back';
import { StaysContext } from '@/components/touch/stays';
import { MissingGame } from '@/components/ui/missing-game';
import { openInPane, settlePanes, type OpenPanes, type PaneId } from '@/domain/games/focus';
import type { Game } from '@/domain/games/game';
import { isFindGroup } from '@/domain/journal/note-categories';
import { placeNearHere } from '@/domain/maps/floors';
import { useKeepAwakeWhile } from '@/state/keep-awake';
import { keepLastPanes, lastPanes } from '@/state/last-panes';
import { useGame, useMaps, useOwnTabs } from '@/state/records';
import { borderWidth, useStyles, type Theme } from '@/theme';
import { focusRoomFor, useLayout, usePageSize, useScreenInsets } from '@/theme/layout';

export default function FocusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const styles = useStyles(makeStyles);
  const game = useGame(id);
  const tabs = useFocusTabs(game);
  if (game === null) return <MissingGame />;
  if (!game || !tabs) return <View style={styles.page} />;
  return <Focus game={game} {...tabs} />;
}

/** The panes, and the buttons around them wherever the page has room. */
function Focus({ game, all, shown }: { game: Game; all: FocusTab[]; shown: FocusTab[] }) {
  const { id } = game;
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const { rail, inClockStrip } = useLayout();
  const room = focusRoomFor(usePageSize());
  const own = useOwnTabs(id);
  const maps = useMaps(id);
  const goals = useFocusGoals(id);
  const timer = useTimerKey(game);
  const photo = usePhotoMenu(id);
  const [managed, setManaged] = useState<PaneId | null>(null);
  const [asked, setAsked] = useState<OpenPanes | undefined>(() => lastPanes(id));
  const rest = useRest(managed !== null || photo.isOpen);
  useKeepAwakeWhile(true);

  const panes = settlePanes(
    asked,
    shown.map((tab) => tab.id),
  );
  useEffect(() => {
    if (asked) keepLastPanes(id, asked);
  }, [id, asked]);
  // One pane is the one that was made large, so folding the phone keeps it.
  const isOne = room === 'one' || panes.full !== null;
  const visible: PaneId[] = isOne ? [panes.full ?? 'first'] : ['first', 'second'];
  const open = (pane: PaneId, tab: string) => setAsked(openInPane(panes, pane, tab));

  /** A note goes where the player is looking: in an open tab of their own, or else in an open category. */
  const write = () => {
    const openTabs = visible.map((pane) => panes[pane]);
    const tab = openTabs.find((one) => own?.some((mine) => mine.id === one));
    const find = openTabs.find(isFindGroup);
    writeEntry({
      id,
      kind: find && !tab ? 'discovery' : 'note',
      tab,
      find: tab ? undefined : find,
      place: placeNearHere(maps ?? []) ?? undefined,
    });
  };
  const back = () => leaveToGame(id);
  const adds = addKeys(id, write, photo.open);

  const hasColumn = inClockStrip || room === 'beside';
  const side = inClockStrip && rail ? rail : 'right';
  const width = inClockStrip ? insets[side] : columnWidth + insets.right;
  const edges = { left: insets.left, right: insets.right, ...(hasColumn && { [side]: width }) };
  const { isResting } = rest;
  const { current } = goals;
  const isGoalOpen = visible.some((pane) => panes[pane] === 'goals');
  const showGoal = () => {
    if (shown.some((tab) => tab.id === 'goals')) open(visible[0], 'goals');
    else openGoals(id);
  };

  const pane = (which: PaneId, index: number) => {
    const isFirst = index === 0;
    const isLast = index === visible.length - 1;
    const isBeside = visible.length === 2 && room === 'beside';
    // Each keeps clear of its own edges, so the two meet in the middle of the window.
    const padding = {
      paddingTop: isFirst || isBeside ? insets.top : 0,
      paddingBottom: (isLast || isBeside) && (hasColumn || isResting) ? insets.bottom : 0,
      paddingLeft: isBeside && !isFirst ? 0 : edges.left,
      paddingRight: isBeside && isFirst ? 0 : edges.right,
    };
    return (
      <View
        key={which}
        style={[styles.pane, !isFirst && (isBeside ? styles.besideLine : styles.belowLine), padding]}>
        {isFirst && !hasColumn && !isResting && (
          <FocusHeader title={game.title} timer={timer} onBack={back} />
        )}
        {isFirst && current && !isGoalOpen && <GoalLine goal={current} onPress={showGoal} />}
        {!isResting && (
          <FocusTabRow
            tabs={shown}
            open={panes[which]}
            onOpen={(tab) => open(which, tab)}
            onManage={() => setManaged(which)}
            fill={
              room === 'one'
                ? undefined
                : {
                    isFull: isOne,
                    onPress: () => setAsked({ ...panes, full: isOne ? null : which }),
                  }
            }
          />
        )}
        <View style={styles.content}>
          <FocusPane key={panes[which]} gameId={id} tab={panes[which]} goals={goals} />
        </View>
        {isLast && !hasColumn && !isResting && <FocusFoot adds={adds} bottom={insets.bottom} />}
      </View>
    );
  };

  return (
    <RestContext value={rest}>
      <StaysContext value={rest.onStay}>
        <View testID="focus" style={[styles.page, room === 'beside' && styles.beside]} {...rest.touches}>
          <BackKey onPress={back} />
          {visible.map(pane)}
          {hasColumn && (
            <FocusColumn timer={timer} adds={adds} isAway={isResting} width={width} onBack={back} />
          )}
        </View>
        {photo.menu}
        {managed && (
          <FocusTabsMenu
            gameId={id}
            all={all}
            shown={shown}
            onMade={(tab) => open(managed, tab)}
            onClose={() => setManaged(null)}
          />
        )}
      </StaysContext>
    </RestContext>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    beside: { flexDirection: 'row' },
    pane: { flex: 1, flexBasis: 0, overflow: 'hidden' },
    besideLine: { borderLeftWidth: borderWidth, borderColor: colors.panelLine },
    belowLine: { borderTopWidth: borderWidth, borderColor: colors.panelLine },
    content: { flex: 1 },
  });
