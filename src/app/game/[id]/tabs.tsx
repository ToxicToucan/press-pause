import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { useGameTabs } from '@/components/game-tabs';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo } from '@/components/world-links';
import { fromTabChoices, tabIds, tabs, toTabChoices, type TabChoices } from '@/domain/tabs';
import { useGame, useJournal } from '@/state/journal-provider';

/** Turns the tabs of one game on and off. */
export default function TabsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const shown = useGameTabs(game);
  const [failed, setFailed] = useState(false);
  if (!game || !shown) return <Screen />;

  async function save(choices: TabChoices) {
    setFailed(false);
    try {
      await games.setTabs(id, fromTabChoices(choices));
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))} />
      <AppText variant="screenTitle">Tabs</AppText>
      <Panel main label={game.title}>
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View>
          {tabIds
            .filter((tab) => tab !== 'journal')
            .map((tab) => {
              const checked = shown.ids.includes(tab);
              const count = shown.counts[tab];
              return (
                <CheckRow
                  key={tab}
                  label={tabs[tab]}
                  about={count > 0 ? `${count} saved` : undefined}
                  checked={checked}
                  onPress={() => void save({ ...toTabChoices(game.tabs), [tab]: !checked })}
                />
              );
            })}
        </View>
        {game.tabs && (
          <Button label="Use the usual tabs for its genre" kind="quiet" onPress={() => void save({})} />
        )}
        <AppText variant="small">
          Turning a tab off keeps everything in it. Discoveries stay in Journal too. A tab you haven&apos;t
          turned off comes on when you save something in it.
        </AppText>
      </Panel>
    </Screen>
  );
}
