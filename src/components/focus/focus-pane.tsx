/** One pane of Focus Mode: whatever its open tab shows. */

import { useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { isFindGroup } from '@/domain/journal/note-categories';
import { useOwnTabs } from '@/state/records';
import { space } from '@/theme';

import { AchievementsTab } from '@/components/journal/achievements';
import { CategoryTab } from '@/components/journal/category-tab';
import { OwnTabPage } from '@/components/journal/own-tab';
import { PeopleTab } from '@/components/journal/people-tab';
import { PageEnd } from '@/components/page/page-end';
import { PageScroll } from '@/components/page/page-scroll';
import { ControlsBox } from '@/components/session/controls-box';
import { TrashBin, useBin } from '@/components/touch/trash-bin';

import { GoalsPane, type FocusGoals } from './focus-goals';
import { GuidePane } from './focus-guide';
import { MapPane } from './focus-map';
import { PinnedPane } from './focus-pinned';
import { Sleeps } from './rest';

/** A tab that the page of the game has too, as it is there. Its lines can be moved here as well. */
function FromGame({ children }: PropsWithChildren) {
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const [isHeld, setIsHeld] = useState(false);
  const bin = useBin();
  const scroll = useMemo(
    () => ({ scroller, place: () => offset.current, lock: setIsHeld, bin }),
    [scroller, bin],
  );
  return (
    <View style={styles.fill}>
      <ScrollView
        ref={scroller}
        scrollEnabled={!isHeld}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => {
          offset.current = nativeEvent.contentOffset.y;
        }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}>
        <PageScroll value={scroll}>
          <PageEnd own>
            <Sleeps fills>{children}</Sleeps>
          </PageEnd>
        </PageScroll>
      </ScrollView>
      <TrashBin bin={bin} />
    </View>
  );
}

/** Everything a tab can be, by its id. */
export function FocusPane({ gameId, tab, goals }: { gameId: string; tab: string; goals: FocusGoals }) {
  const own = useOwnTabs(gameId)?.find(({ id }) => id === tab);
  if (tab === 'goals') return <GoalsPane gameId={gameId} goals={goals} />;
  if (tab === 'map') return <MapPane gameId={gameId} />;
  if (tab === 'guide') return <GuidePane gameId={gameId} />;
  if (tab === 'pinned') return <PinnedPane gameId={gameId} />;
  return (
    <FromGame>
      {tab === 'controls' && <ControlsBox gameId={gameId} />}
      {tab === 'notes' && <CategoryTab gameId={gameId} group={null} />}
      {tab === 'person' && <PeopleTab gameId={gameId} />}
      {tab === 'achievement' && <AchievementsTab gameId={gameId} />}
      {isFindGroup(tab) && <CategoryTab gameId={gameId} group={tab} />}
      {own && <OwnTabPage gameId={gameId} tab={own} />}
    </FromGame>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, padding: space.md },
});
