/** Turns the tabs of a game on and off. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { useGameTabs } from '@/components/game/game-tabs';
import { LinkRow } from '@/components/ui/link-row';
import { writeTab } from '@/components/journal/own-tab';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { Screen } from '@/components/page/screen';
import { backTo } from '@/components/journal/world-links';
import { plainLook } from '@/domain/games/layouts';
import { fromTabChoices, isTab, tabs, toTabChoices, turnTab, type TabChoices } from '@/domain/games/tabs';
import { useJournal } from '@/state/journal-context';
import { useGame } from '@/state/records';
import { useTheme } from '@/theme';

/** The player's own tabs for one game, and which of the built-in ones are on. */
export default function TabsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const { colors } = useTheme();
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

  async function goBackToUsual(sections: string | null) {
    setFailed(false);
    try {
      await games.setLook(id, { ...plainLook, sections });
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))} />
      <View>
        <AppText variant="screenTitle">Tabs</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      <Panel main label="Your own tabs" note={shown.own.length > 0 ? String(shown.own.length) : undefined}>
        {shown.own.length > 0 && (
          <View>
            {shown.own.map((tab) => (
              <LinkRow
                key={tab.id}
                label={tab.name}
                picture={<PixelEmoji emoji={tab.emoji} color={colors.text} />}
                onPress={() => writeTab(id, tab.id)}
              />
            ))}
          </View>
        )}
        <Button label="+ New tab" onPress={() => writeTab(id)} />
      </Panel>
      <Panel label="Built-in tabs">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View>
          {shown.order
            .map((part) => part.id)
            .filter((tab) => isTab(tab))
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
                  onPress={() => void save(turnTab(toTabChoices(game.tabs), tab, !checked))}
                />
              );
            })}
        </View>
        {(game.tabs || game.tabOrder || game.startingTabs) && (
          <Button
            label="Use the usual tabs for its genre"
            kind="quiet"
            onPress={() => void goBackToUsual(game.sections)}
          />
        )}
        <AppText variant="small">
          On the game&apos;s page, hold a tab to move it or take it away. Turning a tab off keeps everything
          in it. It stays in Journal too. A tab you haven&apos;t turned off comes on when you save something
          in it.
        </AppText>
      </Panel>
    </Screen>
  );
}
