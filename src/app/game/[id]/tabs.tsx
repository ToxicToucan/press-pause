/** Turns the tabs of a game on and off. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Chips } from '@/components/ui/chip';
import { useGameTabs } from '@/components/game/game-tabs';
import { LinkRow } from '@/components/ui/link-row';
import { writeTab } from '@/components/journal/own-tab';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { Screen } from '@/components/page/screen';
import { plainLook } from '@/domain/games/layouts';
import {
  fromTabChoices,
  isTab,
  tabs,
  tabsOfGenre,
  toTabChoices,
  setTabOn,
  type TabChoices,
  type TabId,
} from '@/domain/games/tabs';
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

  // Returns true when it was saved, so that `start` knows if it can open the tab.
  async function save(next: TabChoices) {
    setFailed(false);
    try {
      await games.setTabs(id, fromTabChoices(next));
      return true;
    } catch {
      setFailed(true);
    }
  }

  const choices = toTabChoices(game.tabs);
  const builtIn = shown.order
    .map((part) => part.id)
    .filter((tab) => isTab(tab) && tab !== 'journal') as TabId[];
  const fits = tabsOfGenre(game.genre);
  // Those that fit the genre first.
  const waiting = builtIn
    .filter((tab) => !shown.ids.includes(tab))
    .sort((a, b) => Number(fits.includes(b)) - Number(fits.includes(a)));

  /** Turns it on and opens it, since an empty tab is only wanted for writing in it. */
  async function start(tab: TabId) {
    if (await save(setTabOn(choices, tab, true)))
      router.dismissTo({ pathname: '/game/[id]', params: { id, tab } });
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
      <BackLink onPress={() => leaveToGame(id)} />
      <View>
        <AppText variant="screenTitle">Tabs</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      {failed && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t save. Try again.
        </AppText>
      )}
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
      {waiting.length > 0 && (
        <Panel label="Start a tab">
          <AppText variant="small">
            These come by themselves once something is in them. A tap starts one now.
          </AppText>
          <Chips>
            {waiting.map((tab) => (
              <Button key={tab} label={`+ ${tabs[tab]}`} kind="quiet" small onPress={() => void start(tab)} />
            ))}
          </Chips>
        </Panel>
      )}
      <Panel label="On the page">
        <View>
          {builtIn
            .filter((tab) => shown.ids.includes(tab))
            .map((tab) => {
              const count = shown.counts[tab];
              return (
                <CheckRow
                  key={tab}
                  label={tabs[tab]}
                  about={count > 0 ? `${count} saved` : undefined}
                  checked
                  onPress={() => void save(setTabOn(choices, tab, false))}
                />
              );
            })}
        </View>
        {(game.tabs || game.tabOrder || game.startingTabs) && (
          <Button label="Use the usual tabs" kind="quiet" onPress={() => void goBackToUsual(game.sections)} />
        )}
        <AppText variant="small">
          On the game&apos;s page, hold a tab to move it or take it away. Everything in it stays, also in
          Journal.
        </AppText>
      </Panel>
    </Screen>
  );
}
